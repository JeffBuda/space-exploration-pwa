/** Leaf types for Soldiering. A gate is a junction that swings between its two buses. */

export type GateId = 'G1' | 'G2' | 'G3' | 'G4';

/** 0 is BUS B (the ALT branch), 1 is BUS A (the FWD branch). */
export type GateThrow = 0 | 1;

export type GateThrows = Readonly<Record<GateId, GateThrow>>;

export interface SchematicEdge {
  readonly from: string;
  readonly to: string;
  /** Present on an edge only while the gate sits at this position. */
  readonly requires?: { readonly gate: GateId; readonly position: GateThrow };
}

export interface SoldieringCircuitConfig {
  /** Fixed steps the window stays open. */
  readonly windowSteps: number;
}

export type SoldieringCircuitMode = 'ROUTING' | 'LOCKED' | 'FAULTED' | 'TIMED_OUT';

export interface SoldieringCircuitSimState {
  readonly mode: SoldieringCircuitMode;
  /** Fixed steps run so far. */
  readonly step: number;
  readonly gateThrows: GateThrows;
}

/** A swing of one junction. */
export interface SoldieringCircuitInput {
  readonly gate: GateId;
}
