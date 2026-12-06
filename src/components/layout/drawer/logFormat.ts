/**
 * Pure formatting for state-transition log entries displayed in the
 * Captain's Log drawer tab. Kept in a separate module so LogTab.tsx
 * remains a component-only file (React Fast Refresh rule).
 */
import {
  formatProbeDiscovery,
  formatProbeLaunch,
  formatProbeNotice,
  formatProbePurchase,
} from '@/lib/probeView';
import type { ProbeDirection, ProbeTierId, RetiredProbeNotice } from '@/engine/probe.types';

export interface RawLogEntry {
  seq?: number;
  stateDiff?: Record<string, { prev: unknown; next: unknown }>;
  timestampMs: number;
  fromPhase: string;
  toPhase: string;
  action: { type: string; payload?: Record<string, unknown> } | undefined;
}

export interface LogEntry {
  timestamp: number;
  phase: string;
  message: string;
}

const ACTION_MESSAGES: Record<string, (payload: Record<string, unknown>) => string> = {
  SELECT_BODY: (p) => `Selected body ${String(p.bodyId ?? '')}`,
  EXECUTE_TRADE: (p) =>
    `${String(p.direction).toUpperCase()} ${Number(p.quantity ?? 0)} ${String(p.symbol ?? '')}`,
  ADVANCE_MINING: (p) => `Mined ${Number(p.units ?? 0)} ${String(p.elementSymbol ?? '')}`,
  ENGAGE_WARP: () => 'Engaged warp drive',
  ENTER_SPACEPORT: () => 'Entered spaceport',
  UNDOCK_TO_ORBIT: () => 'Undocked to orbit',
  LEAVE_MARKET: () => 'Left market',
  TAKE_OFF: () => 'Take off',
  BACK_TO_SYSTEM: () => 'Returned to system',
  APPROACH_LANDING: () => 'Approach landing',
  ABORT_LANDING: () => 'Aborted landing',
  ACCEPT_TOW_RECOVERY: () => 'Accepted tow recovery',
  RESET_NEW_RUN: () => 'New run started',
  BUY_PROBE: (p) => formatProbePurchase(p.tierId as ProbeTierId),
  LAUNCH_PROBE: (p) => formatProbeLaunch(p.tierId as ProbeTierId, p.direction as ProbeDirection),
  DISMISS_PROBE_NOTICE: () => 'Dismissed probe report',
};

type StateDiff = NonNullable<RawLogEntry['stateDiff']>;

/** Ids present in a logged `string[]` diff side but not in the other. */
function addedIds(diff: StateDiff[string] | undefined): number {
  if (!diff || !Array.isArray(diff.next)) return 0;
  const before = new Set(Array.isArray(diff.prev) ? (diff.prev as unknown[]) : []);
  return (diff.next as unknown[]).filter((id) => !before.has(id)).length;
}

/**
 * Probe milestones ride on time-driven entries (TICK / TIME_SKIP_CLICK), which have no
 * action message of their own: a probe losing contact, or charting new systems while the
 * ship stays put. Returns null when the diff holds no probe milestone.
 */
function describeProbeMilestone(entry: RawLogEntry): string | null {
  const diff = entry.stateDiff;
  if (!diff) return null;
  const notice = diff.latestRetiredProbeNotice?.next as RetiredProbeNotice | null | undefined;
  if (notice) return formatProbeNotice(notice);
  const shipMoved = 'currentLocationId' in diff || entry.fromPhase !== entry.toPhase;
  const charted = addedIds(diff.revealedNodeIds);
  return charted > 0 && !shipMoved ? formatProbeDiscovery(charted) : null;
}

/** Map a raw state-transition log entry into a human-readable Captain's Log row. */
export function formatLogEntry(entry: RawLogEntry): LogEntry {
  let message: string;
  if (entry.action) {
    const build = ACTION_MESSAGES[entry.action.type];
    message = build
      ? build(entry.action.payload ?? {})
      : (describeProbeMilestone(entry) ?? entry.action.type);
  } else {
    message = 'Transition';
  }
  return {
    timestamp: entry.timestampMs,
    phase: `${entry.fromPhase} → ${entry.toPhase}`,
    message,
  };
}

/** A high-priority `CONTRACT_EXPIRED` Log entry (rendered above the debug log). */
export interface ContractAlertEntry {
  id: string;
  timestamp: number;
  kind: 'CONTRACT_EXPIRED';
  message: string;
}

interface ExpiredNoticeLike {
  id: string;
  expiredAtTick: number;
}

function asNotices(value: unknown): ExpiredNoticeLike[] {
  return Array.isArray(value) ? (value as ExpiredNoticeLike[]) : [];
}

/**
 * Turn the notices a logged transition ADDED to `recentExpiredContracts` into
 * `CONTRACT_EXPIRED` alert entries. `describe` words each notice (the shell backs
 * it with system names and the live slot count), so the Log and the in-screen
 * alert always read the same.
 */
export function formatContractExpiredEntries<N extends ExpiredNoticeLike>(
  entry: Pick<RawLogEntry, 'timestampMs' | 'stateDiff'>,
  describe: (notice: N) => string
): ContractAlertEntry[] {
  const diff = entry.stateDiff?.recentExpiredContracts;
  if (!diff) return [];
  const before = asNotices(diff.prev);
  return (asNotices(diff.next) as N[])
    .filter((n) => !before.some((p) => p.id === n.id && p.expiredAtTick === n.expiredAtTick))
    .map((notice) => ({
      id: `${notice.id}@${notice.expiredAtTick}`,
      timestamp: entry.timestampMs,
      kind: 'CONTRACT_EXPIRED',
      message: describe(notice),
    }));
}
