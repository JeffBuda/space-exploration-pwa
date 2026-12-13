/**
 * Soldiering: swing the junctions so a signal runs from SRC to SINK before the window closes.
 * Routing the signal onto FAULT_GND trips a ground fault. Each attempt's circuit is generated from its key.
 */
import { MINIGAME } from '@/engine/constants';
import type { GateId } from './types';

export const SOLDIERING_CIRCUIT = {
  DURATION_SECONDS: { MIN: 10, MAX: 30, DEFAULT: 18 },
  /** A d100 skip roll at or above this wins. */
  D100_SUCCESS_THRESHOLD: 50,
  MIN_GATES: 3,
  MAX_GATES: 6,
  DEFAULT_GATES: 4,
} as const;

/** The static ceiling: the longest window a run can be tuned to. A run's own window is in its config. */
export const SOLDIERING_CIRCUIT_WINDOW_STEPS =
  SOLDIERING_CIRCUIT.DURATION_SECONDS.MAX * MINIGAME.STEPS_PER_SECOND;

export const SOURCE_NODE = 'SRC';
export const SINK_NODE = 'SINK';
export const FAULT_NODE = 'FAULT_GND';

/** Every junction a circuit can use, in the order a circuit takes them. */
export const ALL_GATE_IDS: readonly GateId[] = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'];
