/** One diagnostic line: what was observed (`text`) and which probe saw it (`label`). */
export interface DebugLogEntry {
  readonly id: number;
  /** Wall-clock milliseconds since the epoch. */
  readonly timestampMs: number;
  readonly label: string;
  readonly text: string;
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

export function appendDebugLog(label: string, text: string, timestampMs = Date.now()): void {
  const entry: DebugLogEntry = { id: nextId, timestampMs, label, text };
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
