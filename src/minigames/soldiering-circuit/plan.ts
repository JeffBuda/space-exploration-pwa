/**
 * The oracle: the shortest swings that lock a circuit. A breadth-first search over junction throws,
 * never stepping onto a state that faults, so the oracle wins every generated circuit.
 */
import type { PlannedInput } from '@/engine/minigames/bind';
import { FAULT_NODE, SINK_NODE } from './constants';
import { energizedNodes } from './sim';
import { maskOf, throwsOf } from './puzzle';
import type { GateId, SoldieringCircuitConfig, SoldieringCircuitInput } from './types';

/** One swing out of a state the search reached: the state it lands on and where it came from. */
interface Step {
  readonly mask: number;
  readonly from: number;
  readonly gate: GateId;
}

const reachOf = (config: SoldieringCircuitConfig, mask: number): readonly string[] =>
  energizedNodes(config.edges, throwsOf(config.activeGateIds, mask));

const isWon = (config: SoldieringCircuitConfig, mask: number): boolean =>
  reachOf(config, mask).includes(SINK_NODE);

const isFaulted = (config: SoldieringCircuitConfig, mask: number): boolean =>
  reachOf(config, mask).includes(FAULT_NODE);

/** The states one swing from `frontier` that are new and do not fault, each reached once. */
function nextLayer(
  config: SoldieringCircuitConfig,
  frontier: readonly number[],
  seen: readonly number[]
): readonly Step[] {
  const gates = config.activeGateIds;
  return frontier
    .flatMap((from) => gates.map((gate, bit) => ({ mask: from ^ (1 << bit), from, gate })))
    .reduce<readonly Step[]>(
      (layer, step) =>
        seen.includes(step.mask) ||
        layer.some((known) => known.mask === step.mask) ||
        isFaulted(config, step.mask)
          ? layer
          : [...layer, step],
      []
    );
}

/** The search layers from `start`, one swing deeper each; a circuit of k junctions needs at most k. */
function searchLayers(
  config: SoldieringCircuitConfig,
  start: number
): readonly (readonly Step[])[] {
  return Array.from({ length: config.activeGateIds.length }).reduce<readonly (readonly Step[])[]>(
    (layers) => {
      const frontier =
        layers.length === 0 ? [start] : (layers[layers.length - 1] ?? []).map((step) => step.mask);
      const seen = [start, ...layers.flat().map((step) => step.mask)];
      return [...layers, nextLayer(config, frontier, seen)];
    },
    []
  );
}

/** The swings that lead from the start to `step`, in the order they are made. */
function swingsTo(step: Step, layers: readonly (readonly Step[])[]): readonly GateId[] {
  const parent = layers.flat().find((candidate) => candidate.mask === step.from);
  return parent === undefined ? [step.gate] : [...swingsTo(parent, layers), step.gate];
}

export function planRoute(
  config: SoldieringCircuitConfig
): readonly PlannedInput<SoldieringCircuitInput>[] {
  const start = maskOf(config.activeGateIds, config.initialThrows);
  const layers = searchLayers(config, start);
  const goal = layers.flat().find((step) => isWon(config, step.mask));
  if (goal === undefined) return [];
  return swingsTo(goal, layers).map((gate, step) => ({ step, input: { gate } }));
}
