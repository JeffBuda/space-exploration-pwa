/**
 * Soldiering: swing the junctions so a signal runs from SRC to SINK before the window closes.
 * Routing the signal onto FAULT_GND trips a ground fault. The schematic is data, not code.
 */
import { MINIGAME } from '@/engine/constants';
import type { GateId, GateThrows, SchematicEdge } from './types';

export const SOLDIERING_CIRCUIT = {
  DURATION_SECONDS: 18,
  /** A d100 skip roll at or above this wins. */
  D100_SUCCESS_THRESHOLD: 50,
} as const;

export const SOLDIERING_CIRCUIT_WINDOW_STEPS =
  SOLDIERING_CIRCUIT.DURATION_SECONDS * MINIGAME.STEPS_PER_SECOND;

export const SOURCE_NODE = 'SRC';
export const SINK_NODE = 'SINK';
export const FAULT_NODE = 'FAULT_GND';

export const GATE_IDS: readonly GateId[] = ['G1', 'G2', 'G3', 'G4'];

/** G1 starts on BUS A: on the ground branch the fault would trip on the first step. */
export const INITIAL_GATE_THROWS: GateThrows = { G1: 1, G2: 0, G3: 0, G4: 0 };

export const SCHEMATIC_EDGES: readonly SchematicEdge[] = [
  { from: SOURCE_NODE, to: 'N1_A', requires: { gate: 'G1', position: 1 } },
  { from: SOURCE_NODE, to: 'N1_B', requires: { gate: 'G1', position: 0 } },
  { from: 'N1_A', to: 'N2_A', requires: { gate: 'G2', position: 1 } },
  { from: 'N1_A', to: 'DEAD_1', requires: { gate: 'G2', position: 0 } },
  { from: 'N1_B', to: FAULT_NODE },
  { from: 'N2_A', to: 'N3_A', requires: { gate: 'G3', position: 1 } },
  { from: 'N2_A', to: 'DEAD_2', requires: { gate: 'G3', position: 0 } },
  { from: 'N3_A', to: 'N4_A', requires: { gate: 'G4', position: 1 } },
  { from: 'N3_A', to: 'DEAD_3', requires: { gate: 'G4', position: 0 } },
  { from: 'N4_A', to: SINK_NODE },
];
