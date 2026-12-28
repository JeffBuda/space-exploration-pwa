/**
 * Pure save migration and validation helpers for Phase 1 programmable Recon Probes.
 * Lives in `src/engine/` so it stays 100% pure, immutable, and portable, while keeping
 * `src/lib/saveMigrations.ts` and `src/lib/persistence.ts` concise.
 */
import { isRecord, lookup } from '@/lib/records';
import type { GameState } from './gameStateMachine.types';
import { DEFAULT_PROBE_INVENTORY, PROBE_SPECS } from './probeBearing';
import { DEFAULT_PROBE_SCRIPT_NAME } from './probeEngine';
import type { ProbeTierId } from './probe.types';

const LEGACY_PROBE_TIER_MAP: Readonly<Record<string, ProbeTierId>> = {
  recon: 'recon_mk1',
  survey: 'recon_mk2',
  recon_mk1: 'recon_mk1',
  recon_mk2: 'recon_mk2',
  recon_mk3: 'recon_mk3',
};

const isWhole = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const isPosInt = (value: unknown): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1;

const isFiniteNum = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isStr = (value: unknown): value is string => typeof value === 'string';

const isStrArr = (value: unknown): boolean => Array.isArray(value) && value.every(isStr);

const isProbeStatus = (value: unknown): boolean =>
  value === 'active' || value === 'traveling' || value === 'faulted';

export function isCurrentProbeTierId(value: unknown): value is ProbeTierId {
  return value === 'recon_mk1' || value === 'recon_mk2' || value === 'recon_mk3';
}

function migrateProbeTierId(value: unknown): ProbeTierId | null {
  return isStr(value) ? (lookup(LEGACY_PROBE_TIER_MAP, value) ?? null) : null;
}

function migrateProbeInventory(value: unknown): unknown {
  if (value === undefined) return DEFAULT_PROBE_INVENTORY;
  if (!isRecord(value)) return value;
  const hasLegacy = 'recon' in value || 'survey' in value;
  const hasCurrent = 'recon_mk1' in value || 'recon_mk2' in value || 'recon_mk3' in value;
  if (hasLegacy && !hasCurrent) {
    return {
      recon_mk1: value.recon ?? 0,
      recon_mk2: value.survey ?? 0,
      recon_mk3: 0,
    };
  }
  return value;
}

function probeProgramDefaults(entry: Record<string, unknown>): Record<string, unknown> {
  return {
    scriptName:
      isStr(entry.scriptName) && entry.scriptName.trim() !== ''
        ? entry.scriptName
        : DEFAULT_PROBE_SCRIPT_NAME,
    source: isStr(entry.source) ? entry.source : '',
    lastVerifiedSnapshot: isStr(entry.lastVerifiedSnapshot) ? entry.lastVerifiedSnapshot : '',
    memory: isRecord(entry.memory) ? entry.memory : {},
    rng: isRecord(entry.rng) ? entry.rng : { words: [], index: 0 },
    fault: entry.fault !== undefined ? entry.fault : null,
    logs: Array.isArray(entry.logs) ? entry.logs : [],
  };
}

function probeCounterDefaults(
  entry: Record<string, unknown>,
  index: number,
  maxRangeLY: number
): Record<string, unknown> {
  return {
    seqId: isPosInt(entry.seqId) ? entry.seqId : index + 1,
    resolvedDirection: isStr(entry.resolvedDirection) ? entry.resolvedDirection : entry.direction,
    status: isProbeStatus(entry.status) ? entry.status : 'traveling',
    maxRangeLY: isFiniteNum(entry.maxRangeLY) ? entry.maxRangeLY : maxRangeLY,
    bodiesScannedCount: isWhole(entry.bodiesScannedCount) ? entry.bodiesScannedCount : 0,
    elementsCatalogedCount: isWhole(entry.elementsCatalogedCount)
      ? entry.elementsCatalogedCount
      : 0,
    turnIndex: isWhole(entry.turnIndex) ? entry.turnIndex : 0,
  };
}

function migrateActiveProbe(entry: unknown, index: number): unknown {
  if (!isRecord(entry)) return entry;
  const tierId = migrateProbeTierId(entry.tierId);
  if (tierId === null || !isStr(entry.id) || !isStr(entry.direction)) return entry;
  return {
    ...probeCounterDefaults(entry, index, PROBE_SPECS[tierId].maxRangeLY),
    ...probeProgramDefaults(entry),
    ...entry,
    tierId,
  };
}

function migrateRetiredNotice(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null || !isRecord(value)) return value;
  const tierId = migrateProbeTierId(value.tierId);
  if (tierId === null) return value;
  return { bodiesScannedCount: 0, elementsCatalogedCount: 0, ...value, tierId };
}

/** Migrate legacy `{ recon, survey }` inventories, active probes, retirement notices & `nextNpcSeqId`. */
export function migrateProbeSlice(legacy: Record<string, unknown>): Record<string, unknown> {
  const activeProbes =
    legacy.activeProbes === undefined
      ? []
      : Array.isArray(legacy.activeProbes)
        ? legacy.activeProbes.map((probe, index) => migrateActiveProbe(probe, index))
        : legacy.activeProbes;
  const maxSeqId = Array.isArray(activeProbes)
    ? activeProbes.reduce<number>(
        (max, entry) =>
          isRecord(entry) && isPosInt(entry.seqId) ? Math.max(max, Number(entry.seqId)) : max,
        0
      )
    : 0;
  const nextNpcSeqId = isPosInt(legacy.nextNpcSeqId)
    ? Math.max(Number(legacy.nextNpcSeqId), maxSeqId + 1)
    : Math.max(1, maxSeqId + 1);
  return {
    ...legacy,
    probes: migrateProbeInventory(legacy.probes),
    activeProbes,
    nextNpcSeqId,
    latestRetiredProbeNotice: migrateRetiredNotice(legacy.latestRetiredProbeNotice),
    lostProbes: legacy.lostProbes ?? [],
    probeChartedEdgeIds: legacy.probeChartedEdgeIds ?? [],
  };
}

function isProbeNavigationValid(probe: Record<string, unknown>): boolean {
  return (
    isStr(probe.id) &&
    isPosInt(probe.seqId) &&
    isCurrentProbeTierId(probe.tierId) &&
    isStr(probe.direction) &&
    isStr(probe.resolvedDirection) &&
    isProbeStatus(probe.status) &&
    isStr(probe.currentNodeId) &&
    isStr(probe.legToNodeId) &&
    isStr(probe.legEdgeId)
  );
}

function isProbeMetricsValid(probe: Record<string, unknown>): boolean {
  return (
    typeof probe.legRemainingSeconds === 'number' &&
    typeof probe.legDistanceLY === 'number' &&
    typeof probe.remainingRangeLY === 'number' &&
    typeof probe.maxRangeLY === 'number' &&
    isStrArr(probe.visitedNodeIds) &&
    isWhole(probe.discoveredCount) &&
    isWhole(probe.bodiesScannedCount) &&
    isWhole(probe.elementsCatalogedCount) &&
    isWhole(probe.turnIndex)
  );
}

function isProbeProgramValid(probe: Record<string, unknown>): boolean {
  return (
    isStr(probe.scriptName) &&
    isStr(probe.source) &&
    isStr(probe.lastVerifiedSnapshot) &&
    Array.isArray(probe.logs)
  );
}

export function isActiveProbeShape(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return isProbeNavigationValid(value) && isProbeMetricsValid(value) && isProbeProgramValid(value);
}

export function isRetiredNoticeShape(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    isStr(value.id) &&
    isCurrentProbeTierId(value.tierId) &&
    isStr(value.direction) &&
    isWhole(value.systemsRevealedCount) &&
    isStr(value.lastSystemName)
  );
}

export function isLostProbeShape(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    isStr(value.id) &&
    isPosInt(value.seqId) &&
    isCurrentProbeTierId(value.tierId) &&
    isStr(value.direction) &&
    isStr(value.lastSystemId) &&
    isStrArr(value.visitedNodeIds) &&
    isWhole(value.discoveredCount) &&
    isWhole(value.bodiesScannedCount) &&
    isWhole(value.elementsCatalogedCount) &&
    isFiniteNum(value.lostAtSeconds) &&
    (value.reason === 'out_of_range' || value.reason === 'dead_end') &&
    Array.isArray(value.logs)
  );
}

export function isValidProbeStateSlice(state: Partial<GameState>): boolean {
  const { probes } = state;
  return (
    isRecord(probes) &&
    isWhole(probes.recon_mk1) &&
    isWhole(probes.recon_mk2) &&
    isWhole(probes.recon_mk3) &&
    isPosInt(state.nextNpcSeqId) &&
    isStrArr(state.probeChartedEdgeIds) &&
    isStrArr(state.knownPirateEdgeIds) &&
    isStrArr(state.knownClearEdgeIds) &&
    Array.isArray(state.activeProbes) &&
    state.activeProbes.every(isActiveProbeShape) &&
    (state.latestRetiredProbeNotice === null ||
      isRetiredNoticeShape(state.latestRetiredProbeNotice)) &&
    (state.lostProbes === undefined ||
      (Array.isArray(state.lostProbes) && state.lostProbes.every(isLostProbeShape)))
  );
}
