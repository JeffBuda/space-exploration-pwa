/**
 * Pure formatting for state-transition log entries displayed in the Log drawer
 * tab. Kept in a separate module so LogTab.tsx remains a component-only file
 * (React Fast Refresh rule).
 */
import { formatConsoleLine, type ConsoleBufferEntry } from '@/lib/consoleBuffer';
import {
  debugLogToText,
  filterDebugLog,
  formatDebugLine,
  type DebugLogEntry,
  type DebugLogFilter,
} from '@/lib/debugLog';
import { STARBOT_DEBUG_LABEL } from '@/lib/starbotDebugLog';
import { pybotVmTraceText, type PyBotVmLogEntry } from '@/lib/pybotVmLog';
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
  minigameLog?: LogNames['minigameLog'],
  probe?: LogNames['probe']
): LogNames {
  let bodyNames: Map<string, string> | undefined;
  const system = (id: string): string => lookup(systems, id)?.name ?? id;
  return {
    minigameLog,
    probe,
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
    ...(described.subcategories ? { subcategories: described.subcategories } : {}),
  };
}

/** `debug`, `financial`, `starbot`, and `pythonvm` are not game categories: each has its own view. */
export type LogFilter = LogCategory | 'all' | 'debug' | 'financial' | 'starbot' | 'pythonvm';

/** Game log entries as pasteable dated, typed lines. */
export function gameLogToText(
  entries: readonly LogEntry[],
  formatTimestamp: (timestampMs: number) => string = formatLogTimestamp
): string {
  return entries
    .map(
      (e) =>
        `${formatTimestamp(e.timestamp)} [${LOG_CATEGORY_LABELS[e.category]}] ${e.message} (${e.phase})`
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
  const line = `${formatLogTimestamp(entry.timestampMs)} [PythonVM:${entry.entityKind}:${entry.entityId}] ${entry.message} (${tags})`;
  const trace = pybotVmTraceText(entry);
  return trace === '' ? line : `${line}\n${trace}`;
}

/** PythonVM telemetry entries as pasteable lines. */
export function pybotVmLogToText(entries: readonly PyBotVmLogEntry[]): string {
  return entries.map(pybotVmEntryToText).join('\n');
}

/**
 * One pasteable Debug report: the probe lines and the captured console and errors interleaved
 * by time, oldest first. A tie keeps the probe line ahead of the console line.
 */
export function debugReportText(
  debugEntries: readonly DebugLogEntry[],
  consoleEntries: readonly ConsoleBufferEntry[]
): string {
  const lines = [
    ...debugEntries.map((entry) => ({ at: entry.timestampMs, text: formatDebugLine(entry) })),
    ...consoleEntries.map((entry) => ({ at: entry.timestampMs, text: formatConsoleLine(entry) })),
  ];
  return lines
    .sort((a, b) => a.at - b.at)
    .map((line) => line.text)
    .join('\n');
}

/**
 * The text the Log filter row's Copy Logs icon copies: exactly the lines the current
 * filters show — never the unfiltered whole. Debug / All logs also carries the console and errors.
 */
export function filteredLogCopyText(args: {
  filter: LogFilter;
  debugFilter: DebugLogFilter;
  logEntries: readonly LogEntry[];
  financialLedger: readonly FinancialLedgerEntry[];
  debugEntries: readonly DebugLogEntry[];
  /** The captured console and errors, which Debug / All logs adds to the probe lines. */
  consoleEntries?: readonly ConsoleBufferEntry[];
  vmEntries?: readonly PyBotVmLogEntry[];
  /** One probe's name: only its lines are copied, as the list shows them. */
  subcategory?: string;
}): string {
  if (args.filter === 'debug') {
    const lines = filterDebugLog(args.debugEntries, args.debugFilter);
    return args.debugFilter === 'all'
      ? debugReportText(lines, args.consoleEntries ?? [])
      : debugLogToText(lines);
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
  const inCategory =
    args.filter === 'all'
      ? args.logEntries
      : args.logEntries.filter((entry) => entry.category === args.filter);
  const { subcategory } = args;
  return gameLogToText(
    subcategory === undefined
      ? inCategory
      : inCategory.filter((entry) => entry.subcategories?.includes(subcategory))
  );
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

interface ExpiredNoticeLike {
  id: string;
  expiredAtTick: number;
}

function asNotices(value: unknown): ExpiredNoticeLike[] {
  return Array.isArray(value)
    ? value.filter((item): item is ExpiredNoticeLike => isRecord(item))
    : [];
}

/**
 * Turn the notices a logged transition ADDED to `recentExpiredContracts` into
 * `CONTRACT_EXPIRED` alert entries. `describe` words each notice (the shell backs
 * it with system names and the live slot count), so the Log and the in-screen
 * alert always read the same.
 */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- N is the caller's notice shape, narrowed from the untyped persisted log diff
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
