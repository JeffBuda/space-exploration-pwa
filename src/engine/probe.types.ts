/**
 * Shared type definitions for Phase 1 programmable Recon Probes.
 *
 * A leaf type module (imports only other engine type modules) so
 * `gameStateMachine.types.ts`, `probeEngine.ts`, and `probeDiscovery.ts`
 * can all depend on it without circular dependencies or `src/pybot/` coupling.
 */
import type { RouteEdge } from './mapTypes';
import type { PyBotFaultSlice, PyBotJsonObject, PyBotRngState } from './pybot.types';

/** Phase 1 range-tiered Recon Probes (all scan systems, scan bodies, and catalog elements). */
export type ProbeTierId = 'recon_mk1' | 'recon_mk2' | 'recon_mk3';

/** Eight compass headings. N is up on the star map (negative map y). */
export type ProbeDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

/** Why a probe stopped transmitting and was automatically removed from the active fleet. */
export type ProbeRetireReason = 'out_of_range' | 'dead_end';

/** Lifecycle status of an active probe in the fleet. */
export type ProbeStatus = 'active' | 'traveling' | 'faulted';

/** Severity level of a probe-emitted log line. */
export type ProbeLogLevel = 'info' | 'warn' | 'error';

/** One log entry emitted by a probe (shown in Comms -> Drones detail and Comms -> Log Probe filter). */
export interface ProbeLogEntry {
  readonly atSeconds: number;
  readonly level: ProbeLogLevel;
  readonly message: string;
}

/** Static tuning for one Recon Probe tier. */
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
  /** True when bodies in every reached system are automatically scanned. */
  readonly scansBodies: boolean;
  /** True when minable elements on scanned bodies are cataloged into the Periodic Table. */
  readonly catalogsElements: boolean;
}

/** Pure result of resolving a requested compass bearing against outgoing unvisited lanes. */
export interface ProbeBearingResolution {
  readonly requestedBearing: ProbeDirection;
  readonly resolvedBearing: ProbeDirection;
  readonly fallbackTriggered: boolean;
  readonly edge: RouteEdge;
  readonly toNodeId: string;
}

/** The bodies and elements a probe was first to scan and catalog. Systems are its `visitedNodeIds`. */
export interface ProbeFindings {
  readonly bodyIds: readonly string[];
  /** Atomic numbers of the Periodic Table elements this probe newly cataloged. */
  readonly elementIds: readonly number[];
}

/** A launched programmable Recon Probe flying one hyperlane leg at a time. */
export interface ActiveProbe {
  readonly id: string;
  /** Explorer name given at launch (`Aldrin-1`); absent on probes launched before names existed. */
  readonly name?: string;
  /** Game seconds at launch; absent on probes launched before it was recorded. */
  readonly launchedAtSeconds?: number;
  /** Monotonic NPC sequence id for canonical turn-queue ordering. */
  readonly seqId: number;
  readonly tierId: ProbeTierId;
  readonly direction: ProbeDirection;
  /** Actual compass bearing resolved for the current leg (differs on bearing fallback). */
  readonly resolvedDirection: ProbeDirection;
  readonly status: ProbeStatus;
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
  /** Maximum range of this probe at launch. */
  readonly maxRangeLY: number;
  /** Every system the probe has been at, origin first (never revisited). */
  readonly visitedNodeIds: readonly string[];
  /** Systems reached so far (the origin is not counted). */
  readonly discoveredCount: number;
  /** Bodies scanned by this probe so far. */
  readonly bodiesScannedCount: number;
  /** Periodic Table elements newly cataloged by this probe so far. */
  readonly elementsCatalogedCount: number;
  /** What the probe found, by id; absent on probes launched before findings were recorded. */
  readonly findings?: ProbeFindings;
  /** Monotonic per-entity turn index (used to scope deterministic per-turn RNG). */
  readonly turnIndex: number;
  /** Attached Python script name (for Comms -> Drones detail pane). */
  readonly scriptName: string;
  /** Attached Python source code. */
  readonly source: string;
  /** Last verified snapshot of the probe's source code (for drift diff). */
  readonly lastVerifiedSnapshot: string;
  /** Bounded JSON memory dictionary persisted per probe. */
  readonly memory: PyBotJsonObject;
  /** Per-probe deterministic RNG state. */
  readonly rng: PyBotRngState;
  /** Latest script fault when `status === 'faulted'`, else null. */
  readonly fault: PyBotFaultSlice | null;
  /** Per-probe emitted log entries, capped at 100 entries. */
  readonly logs: readonly ProbeLogEntry[];
}

/** Summary of the most recent probe that lost contact and was removed (shown in the banner). */
export interface RetiredProbeNotice {
  readonly id: string;
  readonly name?: string;
  readonly tierId: ProbeTierId;
  readonly direction: ProbeDirection;
  readonly resolvedDirection?: ProbeDirection;
  readonly systemsRevealedCount: number;
  readonly bodiesScannedCount?: number;
  readonly elementsCatalogedCount?: number;
  readonly lastSystemId: string;
  readonly lastSystemName: string;
  readonly reason: ProbeRetireReason;
}

/** A probe that lost contact and was removed from the fleet, kept so its findings and logs stay readable. */
export interface LostProbe {
  readonly id: string;
  readonly seqId: number;
  readonly name?: string;
  readonly tierId: ProbeTierId;
  readonly direction: ProbeDirection;
  readonly resolvedDirection: ProbeDirection;
  readonly reason: ProbeRetireReason;
  readonly originNodeId: string;
  /** The last system the probe reached. */
  readonly lastSystemId: string;
  /** Every system the probe was at, origin first. */
  readonly visitedNodeIds: readonly string[];
  readonly discoveredCount: number;
  readonly bodiesScannedCount: number;
  readonly elementsCatalogedCount: number;
  readonly findings?: ProbeFindings;
  readonly maxRangeLY: number;
  readonly remainingRangeLY: number;
  readonly launchedAtSeconds?: number;
  readonly lostAtSeconds: number;
  /** The probe's last log lines, capped like an active probe's. */
  readonly logs: readonly ProbeLogEntry[];
}

/** A probe reaching a system at `atSeconds` into the advance, along the lane `edgeId`. */
export interface ProbeArrival {
  readonly atSeconds: number;
  readonly probeIndex: number;
  readonly probeId: string;
  readonly probeSeqId: number;
  readonly tierId: ProbeTierId;
  readonly nodeId: string;
  readonly edgeId: string;
}

/** Language-blind decision returned by an optional external probe turn evaluator. */
export interface ProbeTurnDecision {
  readonly nextDirection?: ProbeDirection;
  readonly memory?: PyBotJsonObject;
  readonly rng?: PyBotRngState;
  readonly fault?: PyBotFaultSlice | null;
  readonly logs?: readonly ProbeLogEntry[];
}

/**
 * Language-blind turn evaluator callback injected into `advanceProbesBySeconds`.
 * Keeps `src/engine/` completely decoupled from `src/pybot/`.
 */
export type ProbeTurnEvaluator = (
  probe: ActiveProbe,
  atSeconds: number
) => ProbeTurnDecision | null;
