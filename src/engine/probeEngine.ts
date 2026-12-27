/**
 * Pure Phase 1 programmable Recon Probe simulation: purchase, launch,
 * pre-flight range guard + automatic fleet removal, discovery/body-scan/Periodic Table
 * cataloging, and canonical turn-queue stepping shared by `TICK` and `resolveOfflineProgression`.
 *
 * Zero React / DOM / Date / Math.random / `src/pybot/` imports; copy-on-write.
 */
import type { GameState } from './gameStateMachine.types';
import type {
  ActiveProbe,
  ProbeBearingResolution,
  ProbeDirection,
  ProbeLogEntry,
  ProbeRetireReason,
  ProbeTierId,
  ProbeTurnEvaluator,
} from './probe.types';
import { TOTAL_CODEX_ELEMENTS } from './constants';
import { advanceEntityTurnIndex, buildTurnQueue, markNpcFaulted } from './npcEngine';
import {
  DEFAULT_PROBE_INVENTORY,
  nodeAt,
  pickNextProbeEdge,
  PROBE_DIRECTIONS,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  resolveProbeBearing,
  roundOneDecimal,
  type ProbeWorld,
} from './probeBearing';
import {
  appendLostProbe,
  appendProbeLogs,
  applyProbeStep,
  buildLostProbe,
  buildRetiredNotice,
  clearProbeFault,
  DEFAULT_PROBE_SCRIPT_NAME,
  LOST_PROBE_HISTORY_MAX,
  PROBE_LOG_MAX_ENTRIES,
  seedProbe,
  updateProbeScript,
  type ProbeBase,
} from './probeProgramActions';
import { applyArrival, type DiscoverySlice } from './probeDiscovery';
import {
  applyCreditDelta,
  codexVictoryOutcome,
  enterEndGame,
  evaluateFinancialAlerts,
} from './financials';
import { lookup } from '@/lib/records';

export {
  applyProbeStep,
  clearProbeFault,
  DEFAULT_PROBE_INVENTORY,
  DEFAULT_PROBE_SCRIPT_NAME,
  LOST_PROBE_HISTORY_MAX,
  pickNextProbeEdge,
  PROBE_DIRECTIONS,
  PROBE_LOG_MAX_ENTRIES,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  resolveProbeBearing,
  updateProbeScript,
  type ProbeWorld,
};

const TIME_EPSILON = 1e-9;

const SPACEPORT_PHASES: ReadonlySet<GameState['gamePhase']> = new Set([
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
]);

// ── Legs & pre-flight guard ──────────────────────────────────────────────────

type LegStart =
  | { readonly kind: 'leg'; readonly probe: ActiveProbe }
  | { readonly kind: 'retire'; readonly reason: ProbeRetireReason };

function legSeconds(tierId: ProbeTierId, distanceLY: number): number {
  return Math.max(1, Math.round(distanceLY * PROBE_SPECS[tierId].secondsPerLY));
}

function startLeg(world: ProbeWorld, base: ProbeBase, atSeconds: number): LegStart {
  const resolved = resolveProbeBearing(world, base, base.currentNodeId);
  if (!resolved) return { kind: 'retire', reason: 'dead_end' };
  if (base.remainingRangeLY < resolved.edge.distanceLY) {
    return { kind: 'retire', reason: 'out_of_range' };
  }
  const logs = resolved.fallbackTriggered
    ? appendProbeLogs(base.logs, [
        {
          atSeconds,
          level: 'warn',
          message: `Bearing ${resolved.requestedBearing} unavailable; falling back to ${resolved.resolvedBearing}.`,
        },
      ])
    : base.logs;
  return {
    kind: 'leg',
    probe: {
      ...base,
      status: 'traveling',
      resolvedDirection: resolved.resolvedBearing,
      legToNodeId: resolved.toNodeId,
      legEdgeId: resolved.edge.id,
      legDistanceLY: resolved.edge.distanceLY,
      legRemainingSeconds: legSeconds(base.tierId, resolved.edge.distanceLY),
      logs,
    },
  };
}

// ── Purchase & launch ────────────────────────────────────────────────────────

export function buyProbe(state: GameState, tierId: ProbeTierId): GameState {
  const spec = lookup(PROBE_SPECS, tierId);
  if (!spec || !SPACEPORT_PHASES.has(state.gamePhase)) return state;
  const cost = spec.costCredits;
  if (state.credits < cost) return state;
  const paid = applyCreditDelta(state, {
    kind: 'PROBE_BUY',
    deltaCredits: -cost,
    description: `Bought ${spec.name} (-${cost} CR)`,
  });
  return evaluateFinancialAlerts({
    ...paid,
    probes: { ...state.probes, [tierId]: state.probes[tierId] + 1 },
  });
}

export type ProbeLaunchBlocker = 'no_probe' | 'wrong_phase' | 'no_lane' | 'out_of_range';

export function getProbeLaunchBlocker(
  state: GameState,
  tierId: ProbeTierId,
  direction: ProbeDirection
): ProbeLaunchBlocker | null {
  if (!lookup(PROBE_SPECS, tierId) || state.probes[tierId] <= 0) return 'no_probe';
  if (state.activeHop !== null || state.gamePhase === 'INSTALL_GATE') return 'wrong_phase';
  const leg = startLeg(state, seedProbe(state, tierId, direction), state.elapsedSeconds);
  if (leg.kind === 'leg') return null;
  return leg.reason === 'dead_end' ? 'no_lane' : 'out_of_range';
}

export function launchProbe(
  state: GameState,
  tierId: ProbeTierId,
  direction: ProbeDirection,
  options: { readonly source?: string; readonly scriptName?: string } = {}
): GameState {
  if (getProbeLaunchBlocker(state, tierId, direction) !== null) return state;
  const base = seedProbe(state, tierId, direction, options.scriptName, options.source);
  const leg = startLeg(state, base, state.elapsedSeconds);
  if (leg.kind !== 'leg') return state;
  return {
    ...state,
    nextNpcSeqId: state.nextNpcSeqId + 1,
    probes: { ...state.probes, [tierId]: state.probes[tierId] - 1 },
    activeProbes: [...state.activeProbes, leg.probe],
  };
}

/**
 * How a launch toward `direction` would resolve from the ship's system: the lane it would fly and
 * whether that is the heading asked for or the closest fallback. Null when no lane leaves.
 */
export function previewProbeBearing(
  state: GameState,
  tierId: ProbeTierId,
  direction: ProbeDirection
): ProbeBearingResolution | null {
  return resolveProbeBearing(state, seedProbe(state, tierId, direction), state.currentLocationId);
}

export function dismissProbeNotice(state: GameState): GameState {
  return state.latestRetiredProbeNotice === null
    ? state
    : { ...state, latestRetiredProbeNotice: null };
}

// ── Canonical turn-based time stepping (TICK === resolveOfflineProgression) ─

function discoverySliceOf(state: GameState): DiscoverySlice {
  return {
    revealedNodeIds: state.revealedNodeIds,
    scannedSystemIds: state.scannedSystemIds,
    scannedBodyIds: state.scannedBodyIds,
    discoveredElementIds: state.discoveredElementIds,
    universeNodes: state.universeNodes,
    probeChartedEdgeIds: state.probeChartedEdgeIds,
    knownPirateEdgeIds: state.knownPirateEdgeIds,
    knownClearEdgeIds: state.knownClearEdgeIds,
  };
}

function resolveArrivedProbe(
  state: GameState,
  probe: ActiveProbe,
  queueIndex: number,
  atSeconds: number,
  evaluateTurn?: ProbeTurnEvaluator
): GameState {
  const spec = PROBE_SPECS[probe.tierId];
  const arrival = applyArrival(
    state,
    discoverySliceOf(state),
    {
      atSeconds,
      probeIndex: queueIndex,
      probeId: probe.id,
      probeSeqId: probe.seqId,
      tierId: probe.tierId,
      nodeId: probe.legToNodeId,
      edgeId: probe.legEdgeId,
    },
    spec
  );
  const reachedName = nodeAt(state.universeNodes, probe.legToNodeId)?.name ?? probe.legToNodeId;
  const arrivalLog: ProbeLogEntry = {
    atSeconds,
    level: 'info',
    message: `Arrived at ${reachedName}: scanned ${arrival.bodiesScannedDelta} bodies, cataloged ${arrival.elementsCatalogedDelta} elements.`,
  };
  const reached: ProbeBase = advanceEntityTurnIndex({
    ...probe,
    currentNodeId: probe.legToNodeId,
    remainingRangeLY: roundOneDecimal(probe.remainingRangeLY - probe.legDistanceLY),
    visitedNodeIds: [...probe.visitedNodeIds, probe.legToNodeId],
    discoveredCount: probe.discoveredCount + 1,
    bodiesScannedCount: probe.bodiesScannedCount + arrival.bodiesScannedDelta,
    elementsCatalogedCount: probe.elementsCatalogedCount + arrival.elementsCatalogedDelta,
    ...(probe.findings === undefined
      ? {}
      : {
          findings: {
            bodyIds: [...probe.findings.bodyIds, ...arrival.newBodyIds],
            elementIds: [...probe.findings.elementIds, ...arrival.newElementIds],
          },
        }),
    logs: appendProbeLogs(probe.logs, [arrivalLog]),
  });

  const decision =
    evaluateTurn?.({ ...probe, ...reached, legRemainingSeconds: 0 }, atSeconds) ?? null;
  const withDecision: ProbeBase = decision
    ? {
        ...reached,
        direction: decision.nextDirection ?? reached.direction,
        memory: decision.memory ?? reached.memory,
        rng: decision.rng ?? reached.rng,
        fault: decision.fault !== undefined ? decision.fault : reached.fault,
        logs: decision.logs ? appendProbeLogs(reached.logs, decision.logs) : reached.logs,
      }
    : reached;

  const afterDiscovery: GameState = { ...state, ...arrival.slice };

  if (withDecision.fault !== null) {
    const faulted: ActiveProbe = markNpcFaulted({
      ...probe,
      ...withDecision,
      legRemainingSeconds: 0,
    });
    return {
      ...afterDiscovery,
      activeProbes: afterDiscovery.activeProbes.map((p) => (p.id === probe.id ? faulted : p)),
    };
  }

  const nextLeg = startLeg(afterDiscovery, withDecision, atSeconds);
  if (nextLeg.kind === 'retire') {
    return {
      ...afterDiscovery,
      activeProbes: afterDiscovery.activeProbes.filter((p) => p.id !== probe.id),
      latestRetiredProbeNotice: buildRetiredNotice(afterDiscovery, withDecision, nextLeg.reason),
      lostProbes: appendLostProbe(
        afterDiscovery.lostProbes,
        buildLostProbe(afterDiscovery, withDecision, nextLeg.reason, atSeconds)
      ),
    };
  }
  return {
    ...afterDiscovery,
    activeProbes: afterDiscovery.activeProbes.map((p) => (p.id === probe.id ? nextLeg.probe : p)),
  };
}

function stepProbesRecursive(
  state: GameState,
  remainingBudget: number,
  clock: number,
  evaluateTurn?: ProbeTurnEvaluator
): GameState {
  if (remainingBudget <= TIME_EPSILON) return state;
  const queue = buildTurnQueue(state.activeProbes);
  if (queue.length === 0) return state;

  const minLeg = queue.reduce((min, probe) => Math.min(min, probe.legRemainingSeconds), Infinity);
  const eligibleIds = new Set(queue.map((probe) => probe.id));
  if (minLeg > remainingBudget + TIME_EPSILON) {
    return {
      ...state,
      activeProbes: state.activeProbes.map((probe) =>
        eligibleIds.has(probe.id)
          ? {
              ...probe,
              legRemainingSeconds: Math.max(0, probe.legRemainingSeconds - remainingBudget),
            }
          : probe
      ),
    };
  }

  const stepDt = Math.max(0, minLeg);
  const atSeconds = clock + stepDt;
  const advanced: GameState = {
    ...state,
    activeProbes: state.activeProbes.map((probe) => {
      if (!eligibleIds.has(probe.id)) return probe;
      const nextRemaining = probe.legRemainingSeconds - stepDt;
      return { ...probe, legRemainingSeconds: nextRemaining <= TIME_EPSILON ? 0 : nextRemaining };
    }),
  };

  const arrivedQueue = buildTurnQueue(advanced.activeProbes).filter(
    (probe) => probe.legRemainingSeconds <= TIME_EPSILON
  );
  const afterArrivals = arrivedQueue.reduce<GameState>(
    (acc, probe, queueIndex) =>
      resolveArrivedProbe(acc, probe, queueIndex, atSeconds, evaluateTurn),
    advanced
  );
  return stepProbesRecursive(afterArrivals, remainingBudget - stepDt, atSeconds, evaluateTurn);
}

/**
 * Advance every eligible active probe by `deltaSeconds` of game time in canonical
 * `seqId` turn order. Faulted probes skip their turn while remaining in `activeProbes`.
 * Both `TICK` and `resolveOfflineProgression` call this identically for exact parity.
 */
export function advanceProbesBySeconds(
  state: GameState,
  deltaSeconds: number,
  evaluateTurn?: ProbeTurnEvaluator
): GameState {
  if (state.activeProbes.length === 0) return state;
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return state;

  const next = stepProbesRecursive(state, deltaSeconds, state.elapsedSeconds, evaluateTurn);
  if (
    !next.endlessMode &&
    next.gamePhase !== 'END_GAME' &&
    next.discoveredElementIds.length >= TOTAL_CODEX_ELEMENTS
  ) {
    return enterEndGame(next, codexVictoryOutcome());
  }
  return next;
}
