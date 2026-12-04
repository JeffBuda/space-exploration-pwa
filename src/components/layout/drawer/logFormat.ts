/**
 * Pure formatting for state-transition log entries displayed in the
 * Captain's Log drawer tab. Kept in a separate module so LogTab.tsx
 * remains a component-only file (React Fast Refresh rule).
 */

export interface RawLogEntry {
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
