/**
 * Pure reducer helpers for updating a Recon Probe's attached Python script,
 * applying a VM turn step (`PROBE_STEP`), and clearing a probe fault (`PROBE_CLEAR_FAULT`).
 *
 * Zero React / DOM / Date / Math.random / `src/pybot/` imports; copy-on-write immutable.
 */
import { isRecord } from '@/lib/records';
import type {
  GameState,
  PyBotFaultSlice,
  PyBotJsonObject,
  PyBotRngState,
} from './gameStateMachine.types';
import {
  isValidPyBotFault,
  isValidPyBotMemory,
  isValidPyBotRng,
  PYBOT_SOURCE_MAX_BYTES,
  utf8Bytes,
} from './gameStateMachine.pybot';
import type {
  ActiveProbe,
  LostProbe,
  ProbeDirection,
  ProbeLogEntry,
  ProbeRetireReason,
  ProbeTierId,
  RetiredProbeNotice,
} from './probe.types';
import { nodeAt, PROBE_SPECS, type ProbeWorld } from './probeBearing';
import { probeNameFor } from './probeNames';

export const PROBE_LOG_MAX_ENTRIES = 100;
/** How many lost-contact probes the game keeps as readable history; the oldest drops first. */
export const LOST_PROBE_HISTORY_MAX = 200;
export const DEFAULT_PROBE_SCRIPT_NAME = 'Recon Default';

export type ProbeBase = Omit<
  ActiveProbe,
  'legToNodeId' | 'legEdgeId' | 'legDistanceLY' | 'legRemainingSeconds'
>;

export function seedProbe(
  state: GameState,
  tierId: ProbeTierId,
  direction: ProbeDirection,
  scriptName?: string,
  source?: string
): ProbeBase {
  const origin = state.currentLocationId;
  const spec = PROBE_SPECS[tierId];
  const seqId = state.nextNpcSeqId;
  const cleanSource =
    typeof source === 'string' && utf8Bytes(source) <= PYBOT_SOURCE_MAX_BYTES ? source : '';
  const cleanName =
    typeof scriptName === 'string' && scriptName.trim() !== ''
      ? scriptName.trim()
      : DEFAULT_PROBE_SCRIPT_NAME;
  return {
    id: `probe-${seqId}-${tierId}-${direction}`,
    name: probeNameFor(seqId),
    launchedAtSeconds: state.elapsedSeconds,
    seqId,
    tierId,
    direction,
    resolvedDirection: direction,
    status: 'active',
    originNodeId: origin,
    currentNodeId: origin,
    remainingRangeLY: spec.maxRangeLY,
    maxRangeLY: spec.maxRangeLY,
    visitedNodeIds: [origin],
    discoveredCount: 0,
    bodiesScannedCount: 0,
    elementsCatalogedCount: 0,
    findings: { bodyIds: [], elementIds: [] },
    turnIndex: 0,
    scriptName: cleanName,
    source: cleanSource,
    lastVerifiedSnapshot: cleanSource,
    memory: {},
    rng: { words: [], index: 0 },
    fault: null,
    logs: [
      {
        atSeconds: state.elapsedSeconds,
        level: 'info',
        message: `Launched ${spec.name} toward ${direction} (${spec.maxRangeLY} LY).`,
      },
    ],
  };
}

export function buildRetiredNotice(
  world: ProbeWorld,
  probe: ProbeBase,
  reason: ProbeRetireReason
): RetiredProbeNotice {
  return {
    id: `retired-${probe.id}`,
    ...(probe.name === undefined ? {} : { name: probe.name }),
    tierId: probe.tierId,
    direction: probe.direction,
    resolvedDirection: probe.resolvedDirection,
    systemsRevealedCount: probe.discoveredCount,
    bodiesScannedCount: probe.bodiesScannedCount,
    elementsCatalogedCount: probe.elementsCatalogedCount,
    lastSystemId: probe.currentNodeId,
    lastSystemName: nodeAt(world.universeNodes, probe.currentNodeId)?.name ?? probe.currentNodeId,
    reason,
  };
}

const REASON_TEXT: Readonly<Record<ProbeRetireReason, string>> = {
  out_of_range: 'out of range',
  dead_end: 'no lane left to fly',
};

/** The history record of a probe that just lost contact, with a closing log line. */
export function buildLostProbe(
  world: ProbeWorld,
  probe: ProbeBase,
  reason: ProbeRetireReason,
  lostAtSeconds: number
): LostProbe {
  const lastName = nodeAt(world.universeNodes, probe.currentNodeId)?.name ?? probe.currentNodeId;
  const closing: ProbeLogEntry = {
    atSeconds: lostAtSeconds,
    level: 'warn',
    message: `Lost contact at ${lastName}: ${REASON_TEXT[reason]}.`,
  };
  return {
    id: probe.id,
    seqId: probe.seqId,
    ...(probe.name === undefined ? {} : { name: probe.name }),
    tierId: probe.tierId,
    direction: probe.direction,
    resolvedDirection: probe.resolvedDirection,
    reason,
    originNodeId: probe.originNodeId,
    lastSystemId: probe.currentNodeId,
    visitedNodeIds: probe.visitedNodeIds,
    discoveredCount: probe.discoveredCount,
    bodiesScannedCount: probe.bodiesScannedCount,
    elementsCatalogedCount: probe.elementsCatalogedCount,
    ...(probe.findings === undefined ? {} : { findings: probe.findings }),
    maxRangeLY: probe.maxRangeLY,
    remainingRangeLY: probe.remainingRangeLY,
    ...(probe.launchedAtSeconds === undefined
      ? {}
      : { launchedAtSeconds: probe.launchedAtSeconds }),
    lostAtSeconds,
    logs: appendProbeLogs(probe.logs, [closing]),
  };
}

/** Appends `lost` to the history, dropping the oldest records past `LOST_PROBE_HISTORY_MAX`. */
export function appendLostProbe(
  history: readonly LostProbe[] | undefined,
  lost: LostProbe
): readonly LostProbe[] {
  return [...(history ?? []), lost].slice(-LOST_PROBE_HISTORY_MAX);
}

export function appendProbeLogs(
  existing: readonly ProbeLogEntry[],
  added: readonly ProbeLogEntry[]
): readonly ProbeLogEntry[] {
  if (added.length === 0) return existing;
  return [...existing, ...added].slice(-PROBE_LOG_MAX_ENTRIES);
}

export function updateProbeScript(
  state: GameState,
  payload: {
    readonly probeId: string;
    readonly scriptName: string;
    readonly source: string;
    readonly lastVerifiedSnapshot?: string;
  }
): GameState {
  if (!isRecord(payload)) return state;
  if (
    typeof payload.probeId !== 'string' ||
    typeof payload.scriptName !== 'string' ||
    payload.scriptName.trim() === '' ||
    typeof payload.source !== 'string' ||
    utf8Bytes(payload.source) > PYBOT_SOURCE_MAX_BYTES
  ) {
    return state;
  }
  if (!state.activeProbes.some((probe) => probe.id === payload.probeId)) return state;
  const snapshot =
    typeof payload.lastVerifiedSnapshot === 'string' &&
    utf8Bytes(payload.lastVerifiedSnapshot) <= PYBOT_SOURCE_MAX_BYTES
      ? payload.lastVerifiedSnapshot
      : undefined;
  return {
    ...state,
    activeProbes: state.activeProbes.map((probe) =>
      probe.id !== payload.probeId
        ? probe
        : {
            ...probe,
            scriptName: payload.scriptName.trim(),
            source: payload.source,
            lastVerifiedSnapshot: snapshot ?? probe.lastVerifiedSnapshot,
            fault: null,
            status: probe.status === 'faulted' ? 'traveling' : probe.status,
          }
    ),
  };
}

export function applyProbeStep(
  state: GameState,
  payload: {
    readonly probeId: string;
    readonly memory: PyBotJsonObject;
    readonly rng: PyBotRngState;
    readonly fault: PyBotFaultSlice | null;
    readonly status?: 'active' | 'faulted';
    readonly logs?: readonly ProbeLogEntry[];
  }
): GameState {
  if (!isRecord(payload) || typeof payload.probeId !== 'string') return state;
  if (
    !isValidPyBotMemory(payload.memory) ||
    !isValidPyBotRng(payload.rng) ||
    !isValidPyBotFault(payload.fault)
  ) {
    return state;
  }
  if (!state.activeProbes.some((probe) => probe.id === payload.probeId)) return state;
  const addedLogs = Array.isArray(payload.logs) ? payload.logs : [];
  return {
    ...state,
    activeProbes: state.activeProbes.map((probe) => {
      if (probe.id !== payload.probeId) return probe;
      const nextStatus =
        payload.fault !== null || payload.status === 'faulted'
          ? 'faulted'
          : payload.status === 'active'
            ? probe.legRemainingSeconds > 0
              ? 'traveling'
              : 'active'
            : probe.status;
      return {
        ...probe,
        memory: payload.memory,
        rng: payload.rng,
        fault: payload.fault,
        status: nextStatus,
        logs: appendProbeLogs(probe.logs, addedLogs),
      };
    }),
  };
}

export function clearProbeFault(state: GameState, probeId: string): GameState {
  const target = state.activeProbes.find((probe) => probe.id === probeId);
  if (!target || (target.status !== 'faulted' && target.fault === null)) return state;
  return {
    ...state,
    activeProbes: state.activeProbes.map((probe) =>
      probe.id !== probeId
        ? probe
        : { ...probe, fault: null, status: probe.legRemainingSeconds > 0 ? 'traveling' : 'active' }
    ),
  };
}
