/**
 * Pure formatting for state-transition log entries displayed in the
 * Captain's Log drawer tab. Kept in a separate module so LogTab.tsx
 * remains a component-only file (React Fast Refresh rule).
 */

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
};

/** Map a raw state-transition log entry into a human-readable Captain's Log row. */
export function formatLogEntry(entry: RawLogEntry): LogEntry {
  let message: string;
  if (entry.action) {
    const build = ACTION_MESSAGES[entry.action.type];
    message = build ? build(entry.action.payload ?? {}) : entry.action.type;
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
