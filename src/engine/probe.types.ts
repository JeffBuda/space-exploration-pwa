/**
 * Shared type definitions for unmanned space probes.
 *
 * A leaf module (no imports) so `gameStateMachine.types.ts` and `probeEngine.ts`
 * can both depend on it without a circular dependency.
 */

/** Recon maps the systems and hyperlanes it reaches; Survey also scans each one. */
export type ProbeTierId = 'recon' | 'survey';

/** Eight compass headings. N is up on the star map (negative map y). */
export type ProbeDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

/** Why a probe stopped transmitting. */
export type ProbeRetireReason = 'out_of_range' | 'dead_end';

/** Static tuning for one probe tier. */
export interface ProbeSpec {
  readonly name: string;
  /** Whole-integer Credit price. */
  readonly costCredits: number;
  /** Total light-years of hyperlane the probe can cover before it loses contact. */
  readonly maxRangeLY: number;
  /** Real seconds the probe needs per light-year of hyperlane. */
  readonly secondsPerLY: number;
  /** True when every reached system is also scanned (reveals its 1–5 neighbors). */
  readonly scansSystems: boolean;
}

/** A launched probe flying one hyperlane leg at a time. */
export interface ActiveProbe {
  readonly id: string;
  readonly tierId: ProbeTierId;
  readonly direction: ProbeDirection;
  readonly originNodeId: string;
  /** The system the probe last reached (its origin until the first leg completes). */
  readonly currentNodeId: string;
  /** Destination of the leg in flight. */
  readonly legToNodeId: string;
  readonly legEdgeId: string;
  readonly legDistanceLY: number;
  readonly legRemainingSeconds: number;
  /** Light-years of range left, counted up to the last system reached. */
  readonly remainingRangeLY: number;
  /** Every system the probe has been at, origin first (never revisited). */
  readonly visitedNodeIds: readonly string[];
  /** Systems reached so far (the origin is not counted). */
  readonly discoveredCount: number;
}

/** Summary of the most recent probe that lost contact (shown in the help slot). */
export interface RetiredProbeNotice {
  readonly id: string;
  readonly tierId: ProbeTierId;
  readonly direction: ProbeDirection;
  readonly systemsRevealedCount: number;
  readonly lastSystemId: string;
  readonly lastSystemName: string;
  readonly reason: ProbeRetireReason;
}

/** A probe reaching a system at `atSeconds` into the advance, along the lane `edgeId`. */
export interface ProbeArrival {
  readonly atSeconds: number;
  readonly probeIndex: number;
  readonly tierId: ProbeTierId;
  readonly nodeId: string;
  readonly edgeId: string;
}
