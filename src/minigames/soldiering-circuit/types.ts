/** Leaf types for Soldiering. A gate is a junction that swings between its two buses. */

export type GateId = 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6';

/** 0 is BUS B (the ALT branch), 1 is BUS A (the FWD branch). */
export type GateThrow = 0 | 1;

export type GateThrows = Readonly<Record<GateId, GateThrow>>;

export interface SchematicEdge {
  readonly from: string;
  readonly to: string;
  /** Present on an edge only while the gate sits at this position. */
  readonly requires?: { readonly gate: GateId; readonly position: GateThrow };
}

/** One generated circuit: its junctions, its wiring and the throws the window opens on. */
export interface SoldieringCircuitConfig {
  /** Fixed steps the window stays open. */
  readonly windowSteps: number;
  /** The junctions this circuit uses, in order. A gate outside this list is not wired. */
  readonly activeGateIds: readonly GateId[];
  readonly edges: readonly SchematicEdge[];
  readonly initialThrows: GateThrows;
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
