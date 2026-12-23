import { createLogNames, formatLogEntry } from '@/components/layout/drawer/logFormat';
import type { LogEntry, LogNames, RawLogEntry } from '@/components/layout/drawer/logTypes';

/** Resolves engine ids to the names the player sees; built from a run's universe. */
export { createLogNames };

/** One engine state transition as the reducer's logger emits it. */
export interface LogTransition extends Omit<RawLogEntry, 'action'> {
  readonly action: unknown;
}

/** Rows for the raw transitions; noise entries drop out, and an unreadable old entry never throws. */
export function logRowsOf(transitions: readonly LogTransition[], names: LogNames): LogEntry[] {
  return transitions.flatMap((transition) => {
    try {
      const row = formatLogEntry(
        { ...transition, action: transition.action as RawLogEntry['action'] },
        names
      );
      return row ? [row] : [];
    } catch {
      return [];
    }
  });
}

/**
 * Newest entry first. Sorts a copy by timestamp (later list position wins a tie, so the
 * order is stable for entries logged in the same millisecond); the input is never mutated.
 */
export function newestFirst<T extends { timestamp: number }>(entries: readonly T[]): T[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.timestamp - a.entry.timestamp || b.index - a.index)
    .map(({ entry }) => entry);
}
