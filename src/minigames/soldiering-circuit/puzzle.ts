/**
 * The seeded circuit of an attempt: a chain of junctions with one way through to SINK, traps on
 * the other throws, and sometimes a second way through on the last junction. Config side only:
 * the sim reads the circuit it is given and never generates one.
 */
import { createScopedRng, randomIntInclusive, type SeededRng } from '@/engine/codexNaming';
import { ALL_GATE_IDS, FAULT_NODE, SINK_NODE, SOLDIERING_CIRCUIT, SOURCE_NODE } from './constants';
import { energizedNodes } from './sim';
import type {
  GateId,
  GateThrow,
  GateThrows,
  SchematicEdge,
  SoldieringCircuitConfig,
} from './types';

const PUZZLE_SALT = 1733;
const MAX_ATTEMPTS = 32;

export type CircuitWiring = Omit<SoldieringCircuitConfig, 'windowSteps'>;

interface Candidate {
  readonly edges: readonly SchematicEdge[];
  readonly winning: GateThrows;
  readonly gates: readonly GateId[];
}

interface BuildOptions {
  /** Gives the last junction a second way to SINK, so the circuit has two solutions. */
  readonly secondSolution: boolean;
  /** Lets the off-throw of a junction fault instead of dead-ending. */
  readonly traps: boolean;
}

const EMPTY_THROWS: GateThrows = { G1: 0, G2: 0, G3: 0, G4: 0, G5: 0, G6: 0 };

const flip = (position: GateThrow): GateThrow => (position === 1 ? 0 : 1);

const withThrow = (throws: GateThrows, gate: GateId, position: GateThrow): GateThrows => ({
  ...throws,
  [gate]: position,
});

/** The throws of the junctions in `gates` for `mask` (bit i is junction i); unused junctions stay on BUS B. */
export function throwsOf(gates: readonly GateId[], mask: number): GateThrows {
  return gates.reduce<GateThrows>(
    (throws, gate, bit) => withThrow(throws, gate, ((mask >> bit) & 1) === 1 ? 1 : 0),
    EMPTY_THROWS
  );
}

/** The inverse of `throwsOf`: the mask whose bits are the throws of `gates`. */
export function maskOf(gates: readonly GateId[], throws: GateThrows): number {
  return gates.reduce((mask, gate, bit) => mask | (throws[gate] << bit), 0);
}

function junctionEdges(
  gate: GateId,
  from: string,
  to: string,
  winning: GateThrow,
  isLast: boolean,
  rng: SeededRng,
  options: BuildOptions
): readonly SchematicEdge[] {
  const alternate = flip(winning);
  const branchRoll = randomIntInclusive(rng, 0, 2);
  const win: SchematicEdge = { from, to, requires: { gate, position: winning } };
  if (options.secondSolution && isLast) {
    const bridge = `ALT_${gate}`;
    return [
      win,
      { from, to: bridge, requires: { gate, position: alternate } },
      { from: bridge, to: SINK_NODE },
    ];
  }
  const offRoute = options.traps && branchRoll === 0 ? FAULT_NODE : `DEAD_${gate}`;
  return [win, { from, to: offRoute, requires: { gate, position: alternate } }];
}

/** Wires the junctions in order: each has a winning edge onward and an off-route to a trap or dead end. */
function buildCandidate(
  gates: readonly GateId[],
  rng: SeededRng,
  options: BuildOptions
): Candidate {
  const lastIndex = gates.length - 1;
  const built = gates.reduce<{
    readonly from: string;
    readonly edges: readonly SchematicEdge[];
    readonly winning: GateThrows;
  }>(
    (acc, gate, index) => {
      const winning = randomIntInclusive(rng, 0, 1) === 1 ? 1 : 0;
      const to = index === lastIndex ? SINK_NODE : `BUS_${String(index + 1)}`;
      return {
        from: to,
        edges: [
          ...acc.edges,
          ...junctionEdges(gate, acc.from, to, winning, index === lastIndex, rng, options),
        ],
        winning: withThrow(acc.winning, gate, winning),
      };
    },
    { from: SOURCE_NODE, edges: [], winning: EMPTY_THROWS }
  );
  return { edges: built.edges, winning: built.winning, gates };
}

/** How many throws of the junctions reach SINK without touching FAULT_GND. Bounded by 2^gates. */
function solutionCount(gates: readonly GateId[], edges: readonly SchematicEdge[]): number {
  return Array.from({ length: 1 << gates.length }).reduce<number>((count, _, mask) => {
    const nodes = energizedNodes(edges, throwsOf(gates, mask));
    return nodes.includes(SINK_NODE) && !nodes.includes(FAULT_NODE) ? count + 1 : count;
  }, 0);
}

/**
 * The opening throws: the first two junctions swung off the win. Every solution keeps both on the
 * win, so the opening is at least two taps from each solution and never one tap from winning.
 */
function openingThrows(gates: readonly GateId[], winning: GateThrows): GateThrows {
  const [first, second] = gates;
  return withThrow(withThrow(winning, first, flip(winning[first])), second, flip(winning[second]));
}

function circuitFrom(candidate: Candidate): CircuitWiring {
  return {
    activeGateIds: candidate.gates,
    edges: candidate.edges,
    initialThrows: openingThrows(candidate.gates, candidate.winning),
  };
}

/** The opening throws must not fault or lock the circuit on frame 0. */
function isSafeOpening(circuit: CircuitWiring): boolean {
  const nodes = energizedNodes(circuit.edges, circuit.initialThrows);
  return !nodes.includes(FAULT_NODE) && !nodes.includes(SINK_NODE);
}

function attemptCircuit(
  key: string,
  gates: readonly GateId[],
  attempt: number
): CircuitWiring | null {
  const rng = createScopedRng(`${key}::attempt::${String(attempt)}`, PUZZLE_SALT);
  const candidate = buildCandidate(gates, rng, {
    secondSolution: attempt % 2 === 1,
    traps: true,
  });
  const solutions = solutionCount(gates, candidate.edges);
  if (solutions !== 1 && solutions !== 2) return null;
  const circuit = circuitFrom(candidate);
  return isSafeOpening(circuit) ? circuit : null;
}

/**
 * The circuit of the attempt `key` with `gateCount` junctions (clamped to the allowed range). Tries
 * seeded attempts for one with 1 or 2 solutions; the fallback is one way through with no traps, so
 * its opening throws are always safe.
 */
export function generateCircuit(key: string, gateCount: number): CircuitWiring {
  const count = Math.max(
    SOLDIERING_CIRCUIT.MIN_GATES,
    Math.min(SOLDIERING_CIRCUIT.MAX_GATES, Math.round(gateCount))
  );
  const gates = ALL_GATE_IDS.slice(0, count);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const circuit = attemptCircuit(key, gates, attempt);
    if (circuit !== null) return circuit;
  }
  const fallback = buildCandidate(gates, createScopedRng(`${key}::fallback`, PUZZLE_SALT), {
    secondSolution: false,
    traps: false,
  });
  return circuitFrom(fallback);
}
