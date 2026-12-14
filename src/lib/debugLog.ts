/**
 * Subcategory of a Debug line, for the Debug view's filter select: `render` is the
 * viewport/keyboard height trace, `voice` the Web Speech API trace, `starbot` the
 * StarBot audit lines, `other` everything else (test harnesses, future probes).
 */
export type DebugLogCategory = 'render' | 'voice' | 'starbot' | 'other';

/** A category filter value: one subcategory, or `all` for every line. */
export type DebugLogFilter = DebugLogCategory | 'all';

/** The Debug view's filter options, in display order. */
export const DEBUG_LOG_FILTER_OPTIONS: readonly { value: DebugLogFilter; label: string }[] = [
  { value: 'all', label: 'All logs' },
  { value: 'render', label: 'Render' },
  { value: 'voice', label: 'Voice API' },
  { value: 'starbot', label: 'StarBot' },
];

/** One diagnostic line: what was observed (`text`) and which probe saw it (`label`). */
export interface DebugLogEntry {
  readonly id: number;
  /** Wall-clock milliseconds since the epoch. */
  readonly timestampMs: number;
  readonly label: string;
  readonly text: string;
  /**
   * Subcategory for filtering. Optional on hand-built entries (stories/tests):
   * `debugEntryCategory` derives it from `label` when absent.
   */
  readonly category?: DebugLogCategory;
}

/** Labels the viewport/keyboard probes emit; only used to categorize hand-built entries. */
const RENDER_LABEL_PREFIXES: readonly string[] = [
  'focusin',
  'focusout',
  'vv.',
  'window.resize',
  'window.scroll',
  'orientationchange',
  'pageshow',
  'visibilitychange',
  'touchstart',
  'touchend',
  'touchcancel',
  'keyboard',
  'gap-recovery',
  'session',
  'tick',
  'start',
  '+',
  'exp ',
  'mark',
  'cleared',
];

/**
 * The subcategory of an entry: its explicit `category` when the emitter set one
 * (every production probe does), else derived from its `label` so hand-built
 * entries (stories, tests) still land in the right bucket.
 */
export function debugEntryCategory(entry: DebugLogEntry): DebugLogCategory {
  if (entry.category) return entry.category;
  if (entry.label === 'voice-api') return 'voice';
  if (entry.label === 'StarBot') return 'starbot';
  if (RENDER_LABEL_PREFIXES.some((prefix) => entry.label.startsWith(prefix))) return 'render';
  return 'other';
}

/** The lines matching a category filter, oldest first; `all` keeps every line. */
export function filterDebugLog(
  log: readonly DebugLogEntry[],
  filter: DebugLogFilter
): readonly DebugLogEntry[] {
  if (filter === 'all') return log;
  return log.filter((entry) => debugEntryCategory(entry) === filter);
}

/** `Name: message` for a caught value, whatever was thrown; for exception log lines. */
export function formatUnknownError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

/**
 * The log never holds more than this many lines: each new line past it drops the oldest, so
 * memory is bounded (about 0.6 MB of text) however long the app stays open.
 */
export const MAX_DEBUG_ENTRIES = 1500;

let entries: readonly DebugLogEntry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

export function appendDebugLog(
  label: string,
  text: string,
  timestampMs = Date.now(),
  category?: DebugLogCategory
): void {
  const entry: DebugLogEntry =
    category === undefined
      ? { id: nextId, timestampMs, label, text }
      : { id: nextId, timestampMs, label, text, category };
  nextId += 1;
  entries = [...entries.slice(1 - MAX_DEBUG_ENTRIES), entry];
  notify();
}

/** The same array instance until the log changes, as `useSyncExternalStore` requires. */
export function getDebugLog(): readonly DebugLogEntry[] {
  return entries;
}

export function clearDebugLog(): void {
  entries = [];
  notify();
}

/** Drop every line with `label` (e.g. the StarBot subtype), keeping all other lines. */
export function clearDebugLogLabel(label: string): void {
  entries = entries.filter((entry) => entry.label !== label);
  notify();
}

export function subscribeDebugLog(listener: () => void): () => void {
  listeners.add(listener);
  return (): void => {
    listeners.delete(listener);
  };
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

/** Local time with milliseconds ("14:32:07.482"): trace samples land within one animation frame. */
export function formatDebugTimestamp(timestampMs: number): string {
  const date = new Date(timestampMs);
  const clock = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => pad(part, 2))
    .join(':');
  return `${clock}.${pad(date.getMilliseconds(), 3)}`;
}

export function formatDebugLine(entry: DebugLogEntry): string {
  return `${formatDebugTimestamp(entry.timestampMs)} [${entry.label}] ${entry.text}`;
}

/** The whole log as pasteable text, oldest line first. */
export function debugLogToText(log: readonly DebugLogEntry[]): string {
  return log.map(formatDebugLine).join('\n');
}
