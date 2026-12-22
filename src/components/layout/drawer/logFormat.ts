/**
 * Pure formatting for state-transition log entries displayed in the Log drawer
 * tab. Kept in a separate module so LogTab.tsx remains a component-only file
 * (React Fast Refresh rule).
 */
import {
  debugLogToText,
  filterDebugLog,
  type DebugLogEntry,
  type DebugLogFilter,
} from '@/lib/debugLog';
import { STARBOT_DEBUG_LABEL } from '@/lib/starbotDebugLog';
import type { PyBotVmLogEntry } from '@/lib/pybotVmLog';
import { isRecord, lookup } from '@/lib/records';
import type { CelestialBody, FinancialLedgerEntry } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import { formatWholeNumber } from '@/lib/formatNumber';
import { describePhaseChange } from '@/lib/phaseLabels';
import { describeEntry } from './logMessages';
import {
  LOG_CATEGORY_LABELS,
  type LogCategory,
  type LogEntry,
  type LogNames,
  type RawLogEntry,
} from './logTypes';

export { LOG_CATEGORY_LABELS };
export type { LogCategory, LogEntry, LogNames, RawLogEntry };

/** Fallback names for entries whose ids can no longer be resolved. */
export const PLAIN_LOG_NAMES: LogNames = {
  system: (id) => id,
  body: (id) => id,
  lane: (id) => id.split('--').join('–'),
};

/** Name lookups backed by the run's universe (bodies are indexed once, on first use). */
export function createLogNames(
  systems: Readonly<Record<string, Pick<StarNode, 'name'>>>,
  bodiesBySystem: Readonly<Record<string, readonly Pick<CelestialBody, 'id' | 'name'>[]>>,
  minigameLog?: LogNames['minigameLog']
): LogNames {
  let bodyNames: Map<string, string> | undefined;
  const system = (id: string): string => lookup(systems, id)?.name ?? id;
  return {
    minigameLog,
    system,
    lane: (id) => id.split('--').map(system).join('–'),
    body: (id) => {
      bodyNames ??= new Map(
        Object.values(bodiesBySystem).flatMap((bodies) => bodies.map((b) => [b.id, b.name]))
      );
      return bodyNames.get(id) ?? id;
    },
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Concise local date and time: "Dec 6 14:32:07". */
export function formatLogTimestamp(timestampMs: number): string {
  const date = new Date(timestampMs);
  const pad = (n: number): string => String(n).padStart(2, '0');
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  return `${MONTHS[date.getMonth()]} ${date.getDate()} ${time}`;
}

/**
 * Map a raw state-transition log entry into a human-readable Log row, or null for
 * steady-state noise (tap and toggle actions that changed nothing worth reporting).
 */
export function formatLogEntry(
  entry: RawLogEntry,
  names: LogNames = PLAIN_LOG_NAMES
): LogEntry | null {
  const described = describeEntry(entry, names);
  if (!described) return null;
  return {
    timestamp: entry.timestampMs,
    phase: describePhaseChange(entry.fromPhase, entry.toPhase),
    message: described.message,
    category: described.category,
  };
}

/** `debug`, `financial`, `starbot`, and `pythonvm` are not game categories: each has its own view. */
export type LogFilter = LogCategory | 'all' | 'debug' | 'financial' | 'starbot' | 'pythonvm';

/** Game log entries as pasteable dated, typed lines. */
export function gameLogToText(entries: readonly LogEntry[]): string {
  return entries
    .map(
      (e) =>
        `${formatLogTimestamp(e.timestamp)} [${LOG_CATEGORY_LABELS[e.category]}] ${e.message} (${e.phase})`
    )
    .join('\n');
}

/** One PythonVM telemetry record as a pasteable line. */
export function pybotVmEntryToText(entry: PyBotVmLogEntry): string {
  const tags = [
    `instr=${entry.instructions}`,
    `stack=${entry.peakStack}`,
    `alloc=${entry.allocations}`,
    `mem=${entry.memoryBytes}B`,
    `${entry.elapsedMs.toFixed(1)}ms`,
    ...(entry.faultKind ? [`fault=${entry.faultKind}`] : []),
    ...(entry.checkDurationMs !== undefined ? [`check=${entry.checkDurationMs.toFixed(1)}ms`] : []),
    ...(entry.debugEvent ? [`debug=${entry.debugEvent}`] : []),
    ...(entry.workerReset ? ['worker-reset'] : []),
  ].join(' ');
  return `${formatLogTimestamp(entry.timestampMs)} [PythonVM:${entry.entityKind}:${entry.entityId}] ${entry.message} (${tags})`;
}

/** PythonVM telemetry entries as pasteable lines. */
export function pybotVmLogToText(entries: readonly PyBotVmLogEntry[]): string {
  return entries.map(pybotVmEntryToText).join('\n');
}

/**
 * The text the Log filter row's Copy Logs icon copies: exactly the lines the current
 * filters show — never the unfiltered whole.
 */
export function filteredLogCopyText(args: {
  filter: LogFilter;
  debugFilter: DebugLogFilter;
  logEntries: readonly LogEntry[];
  financialLedger: readonly FinancialLedgerEntry[];
  debugEntries: readonly DebugLogEntry[];
  vmEntries?: readonly PyBotVmLogEntry[];
}): string {
  if (args.filter === 'debug') {
    return debugLogToText(filterDebugLog(args.debugEntries, args.debugFilter));
  }
  if (args.filter === 'starbot') {
    return debugLogToText(args.debugEntries.filter((e) => e.label === STARBOT_DEBUG_LABEL));
  }
  if (args.filter === 'pythonvm') {
    return pybotVmLogToText(args.vmEntries ?? []);
  }
  if (args.filter === 'financial') {
    return args.financialLedger.map(financialEntryToText).join('\n');
  }
  const visible =
    args.filter === 'all'
      ? args.logEntries
      : args.logEntries.filter((entry) => entry.category === args.filter);
  return gameLogToText(visible);
}

/** One financial ledger line as pasteable text, mirroring the rendered Financial row. */
export function financialEntryToText(entry: FinancialLedgerEntry): string {
  const signed =
    entry.deltaCredits > 0
      ? `+${formatWholeNumber(entry.deltaCredits)}`
      : formatWholeNumber(entry.deltaCredits);
  const kind = entry.kind.replace(/_/g, ' ');
  return `${formatLogTimestamp(entry.timestampElapsedSeconds)} [${kind}] ${signed} CR · ${entry.description} (Balance ${formatWholeNumber(entry.balanceAfter)} CR)`;
}

/** A high-priority `CONTRACT_EXPIRED` Log entry (rendered above the log). */
export interface ContractAlertEntry {
  id: string;
  timestamp: number;
  kind: 'CONTRACT_EXPIRED';
  message: string;
}

export interface ExpiredNoticeLike {
  readonly id: string;
  readonly expiredAtTick: number;
  readonly title: string;
  readonly originSystemId: string;
  readonly destinationSystemId: string;
  readonly bidCredits: number;
  readonly depositCredits: number;
}

function toExpiredNotice(value: unknown): ExpiredNoticeLike | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.expiredAtTick !== 'number') {
    return null;
  }
  return {
    id: value.id,
    expiredAtTick: value.expiredAtTick,
    title: typeof value.title === 'string' ? value.title : 'Delivery',
    originSystemId: typeof value.originSystemId === 'string' ? value.originSystemId : '',
    destinationSystemId:
      typeof value.destinationSystemId === 'string' ? value.destinationSystemId : '',
    bidCredits: typeof value.bidCredits === 'number' ? value.bidCredits : 0,
    depositCredits: typeof value.depositCredits === 'number' ? value.depositCredits : 0,
  };
}

function asNotices(value: unknown): ExpiredNoticeLike[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const notice = toExpiredNotice(item);
    return notice ? [notice] : [];
  });
}

/**
 * Turn the notices a logged transition ADDED to `recentExpiredContracts` into
 * `CONTRACT_EXPIRED` alert entries. `describe` words each notice (the shell backs
 * it with system names and the live slot count), so the Log and the in-screen
 * alert always read the same.
 */
export function formatContractExpiredEntries(
  entry: Pick<RawLogEntry, 'timestampMs' | 'stateDiff'>,
  describe: (notice: ExpiredNoticeLike) => string
): ContractAlertEntry[] {
  const diff = entry.stateDiff?.recentExpiredContracts;
  if (!diff) return [];
  const before = asNotices(diff.prev);
  return asNotices(diff.next)
    .filter((n) => !before.some((p) => p.id === n.id && p.expiredAtTick === n.expiredAtTick))
    .map((notice) => ({
      id: `${notice.id}@${notice.expiredAtTick}`,
      timestamp: entry.timestampMs,
      kind: 'CONTRACT_EXPIRED',
      message: describe(notice),
    }));
}
