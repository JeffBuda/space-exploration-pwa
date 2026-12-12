/**
 * Soldiering as an extended state machine. ROUTING runs while the window is open. A signal that
 * reaches SINK locks the circuit (a win); one that reaches FAULT_GND trips a fault; one still
 * unrouted when the window closes times out. Integer-only, so every engine agrees.
 */
import { MINIGAME } from '@/engine/constants';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import {
  ALL_GATE_IDS,
  FAULT_NODE,
  SINK_NODE,
  SOLDIERING_CIRCUIT_WINDOW_STEPS,
  SOURCE_NODE,
} from './constants';
import type {
  GateId,
  GateThrow,
  GateThrows,
  SchematicEdge,
  SoldieringCircuitConfig,
  SoldieringCircuitInput,
  SoldieringCircuitMode,
  SoldieringCircuitSimState,
} from './types';

export const SOLDIERING_CIRCUIT_MAX_STEPS = SOLDIERING_CIRCUIT_WINDOW_STEPS;

function isActive(edge: SchematicEdge, gateThrows: GateThrows): boolean {
  return edge.requires === undefined || gateThrows[edge.requires.gate] === edge.requires.position;
}

/** One layer of the signal: every active edge out of a reached node reaches its far end. */
function extendReach(
  edges: readonly SchematicEdge[],
  reached: readonly string[],
  gateThrows: GateThrows
): readonly string[] {
  return edges.reduce<readonly string[]>(
    (acc, edge) =>
      isActive(edge, gateThrows) && acc.includes(edge.from) && !acc.includes(edge.to)
        ? [...acc, edge.to]
        : acc,
    reached
  );
}

/** The nodes the signal reaches from SOURCE. The layers are bounded by the edge count. */
export function energizedNodes(
  edges: readonly SchematicEdge[],
  gateThrows: GateThrows
): readonly string[] {
  return Array.from({ length: edges.length }).reduce<readonly string[]>(
    (reached) => extendReach(edges, reached, gateThrows),
    [SOURCE_NODE]
  );
}

function modeAfter(
  config: SoldieringCircuitConfig,
  gateThrows: GateThrows,
  step: number
): SoldieringCircuitMode {
  const nodes = energizedNodes(config.edges, gateThrows);
  if (nodes.includes(FAULT_NODE)) return 'FAULTED';
  if (nodes.includes(SINK_NODE)) return 'LOCKED';
  return step >= config.windowSteps ? 'TIMED_OUT' : 'ROUTING';
}

function toggleGate(
  config: SoldieringCircuitConfig,
  gateThrows: GateThrows,
  gate: GateId
): GateThrows {
  if (!config.activeGateIds.includes(gate)) return gateThrows;
  const nextThrow: GateThrow = gateThrows[gate] === 1 ? 0 : 1;
  return { ...gateThrows, [gate]: nextThrow };
}

function stepRouting(
  config: SoldieringCircuitConfig,
  state: SoldieringCircuitSimState,
  input: SoldieringCircuitInput | null
): SoldieringCircuitSimState {
  const gateThrows = input ? toggleGate(config, state.gateThrows, input.gate) : state.gateThrows;
  const step = state.step + 1;
  return { mode: modeAfter(config, gateThrows, step), step, gateThrows };
}

function stepSoldieringCircuit(
  config: SoldieringCircuitConfig,
  state: SoldieringCircuitSimState,
  input: SoldieringCircuitInput | null
): SoldieringCircuitSimState {
  switch (state.mode) {
    case 'ROUTING':
      return stepRouting(config, state, input);
    case 'LOCKED':
    case 'FAULTED':
    case 'TIMED_OUT':
      return state;
  }
}

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'ROUTING', to: 'ROUTING', on: 'step' },
  { from: 'ROUTING', to: 'LOCKED', on: 'signal reaches SINK' },
  { from: 'ROUTING', to: 'FAULTED', on: 'signal reaches FAULT_GND' },
  { from: 'ROUTING', to: 'TIMED_OUT', on: 'window closed' },
];

function decodeInput(raw: readonly number[]): SoldieringCircuitInput | null {
  const [index] = raw;
  if (raw.length !== 1 || !Number.isInteger(index) || index < 0 || index >= ALL_GATE_IDS.length) {
    return null;
  }
  return { gate: ALL_GATE_IDS[index] };
}

export const SOLDIERING_CIRCUIT_SIM: MinigameSim<
  SoldieringCircuitConfig,
  SoldieringCircuitSimState,
  SoldieringCircuitInput
> = {
  maxSteps: SOLDIERING_CIRCUIT_MAX_STEPS,
  inputBudget: { maxEvents: MINIGAME.MAX_LOG_EVENTS, arity: 1 },
  transitions: TRANSITIONS,
  init: (config) => ({ mode: 'ROUTING', step: 0, gateThrows: config.initialThrows }),
  step: stepSoldieringCircuit,
  isTerminal: (state) => state.mode !== 'ROUTING',
  isWin: (state) => state.mode === 'LOCKED',
  decodeInput,
  encodeInput: (input) => [ALL_GATE_IDS.indexOf(input.gate)],
};
