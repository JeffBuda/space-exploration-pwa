/**
 * In-app ring buffer for `console.*` and uncaught runtime errors.
 *
 * The buffer lives in memory, so a reload (the usual recovery after a crash) would wipe the very
 * evidence of the crash. Warnings and errors are therefore also kept in a small slot of the
 * injected storage and restored, marked as from the previous page load, when the next page installs.
 *
 * On a phone with no desktop Web Inspector attached, the only way to see what the
 * browser/JS runtime actually said is to keep it ourselves: installing the interceptor
 * binds each original `console` method once, captures a safely serialized copy of
 * every call (plus `window` `error`/`unhandledrejection` events, stack included, and
 * scripts, stylesheets and images that fail to load) into
 * a bounded FIFO buffer, and always calls through to the original method. A re-entrancy
 * guard keeps capture (or a listener reacting to it) from recursing into the logger.
 * Nothing here touches game state; it only observes.
 */
import { applyFormatSpecifiers } from './consoleFormat';
import { formatDebugTimestamp } from './debugLog';
import { noop } from './noop';
import { isRecord, lookup } from './records';

export type ConsoleBufferLevel =
  'log' | 'info' | 'warn' | 'error' | 'debug' | 'trace' | 'unhandled';

export interface ConsoleBufferEntry {
  readonly id: number;
  /** Wall-clock milliseconds since the epoch. */
  readonly timestampMs: number;
  readonly level: ConsoleBufferLevel;
  readonly message: string;
  /** Stack trace or serialized detail, when the entry carries more than its message. */
  readonly detail: string | null;
}

/** The buffer never holds more than this many entries: each new entry past it drops the oldest. */
export const MAX_CONSOLE_ENTRIES = 750;

/** Storage slot for the warnings and errors that outlive a page load. */
export const PERSISTED_CONSOLE_KEY = 'space-exploration:console-warnings';
/** The slot keeps at most this many of the newest warnings and errors. */
export const MAX_PERSISTED_CONSOLE_ENTRIES = 50;
/** Starts the message of every entry restored from an earlier page load. */
export const PREVIOUS_LOAD_PREFIX = '[previous page load] ';

const MAX_STRING_CHARS = 1000;
const MAX_MESSAGE_CHARS = 4000;
const MAX_DEPTH = 3;
const MAX_KEYS = 20;
const MAX_ARRAY_ITEMS = 20;

const interceptedLevels = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const;
type InterceptedLevel = (typeof interceptedLevels)[number];

type ConsoleMethod = (...args: readonly unknown[]) => void;

interface ConsoleLike {
  log: ConsoleMethod;
  info: ConsoleMethod;
  warn: ConsoleMethod;
  error: ConsoleMethod;
  debug: ConsoleMethod;
  trace: ConsoleMethod;
}

/** The slice of `window` the interceptor subscribes to; the app entry passes the real `window`. */
type ConsoleErrorTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/** The slice of `localStorage` that carries warnings and errors across a reload. */
export interface ConsoleBufferStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface ConsoleBufferInstallTarget {
  readonly consoleLike?: ConsoleLike;
  /** Where warnings and errors survive a reload (the app entry passes `localStorage`); omitted, nothing is kept. */
  readonly storage?: ConsoleBufferStorage;
  /** Uncaught-error source (the app entry passes `window`); omitted in tests that only capture console calls. */
  readonly errorTarget?: ConsoleErrorTarget;
  /** Wall clock for entry timestamps (the app entry passes `Date.now`); portable lib code never reads `Date` itself. */
  readonly now?: () => number;
}

let entries: readonly ConsoleBufferEntry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
let isCapturing = false;
let clock: () => number = () => 0;
let installedRestore: (() => void) | null = null;
let storage: ConsoleBufferStorage | null = null;

function notify(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

function truncate(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, maxChars)}…[truncated]` : text;
}

/** DOM nodes would serialize as huge/cyclic graphs; the tag, id and classes are the useful identity. */
function describeElement(value: Element): string {
  const id = value.id ? `#${value.id}` : '';
  const classes = value.className
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((name) => `.${name}`)
    .join('');
  return `<${value.tagName.toLowerCase()}${id}${classes}>`;
}

/** The tag and address of an element that failed to load, such as `script /assets/App-1a2b.js`. */
function describeResource(element: Element): string {
  const address = element.getAttribute('src') ?? element.getAttribute('href');
  const tag = element.tagName.toLowerCase();
  return address === null ? tag : `${tag} ${address}`;
}

function errorDetail(error: Error): string {
  const header = `${error.name}: ${error.message}`;
  return truncate(error.stack ? `${header}\n${error.stack}` : header, MAX_MESSAGE_CHARS);
}

function isPlainRecord(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Rendering for non-object values; null when `value` is an object needing structural handling. */
function serializePrimitive(value: unknown): string | null {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return truncate(JSON.stringify(value), MAX_STRING_CHARS);
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'bigint') return `${value.toString()}n`;
  if (typeof value === 'symbol') return value.toString();
  if (typeof value === 'function') return `[Function ${value.name || 'anonymous'}]`;
  return null;
}

/** Bounded, cycle-safe rendering of one logged value; never throws on hostile input. */
function serializeValue(value: unknown, depth: number, seen: ReadonlySet<object>): string {
  const primitive = serializePrimitive(value);
  if (primitive !== null || typeof value !== 'object' || value === null) return primitive ?? '';
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (typeof Element !== 'undefined' && value instanceof Element) return describeElement(value);
  if (seen.has(value)) return '[Circular]';
  if (depth >= MAX_DEPTH) return Array.isArray(value) ? '[…]' : '{…}';
  const nextSeen = new Set(seen).add(value);
  if (Array.isArray(value)) {
    const items = value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => serializeValue(item, depth + 1, nextSeen));
    const extra =
      value.length > MAX_ARRAY_ITEMS ? `, …+${String(value.length - MAX_ARRAY_ITEMS)}` : '';
    return `[${items.join(', ')}${extra}]`;
  }
  if (!isPlainRecord(value)) return Object.prototype.toString.call(value);
  const parts = Object.entries(value)
    .slice(0, MAX_KEYS)
    .map(([key, item]) => `${key}: ${serializeValue(item, depth + 1, nextSeen)}`);
  const total = Object.keys(value).length;
  const extra = total > MAX_KEYS ? `, …+${String(total - MAX_KEYS)} keys` : '';
  return `{${parts.join(', ')}${extra}}`;
}

function pushEntry(level: ConsoleBufferLevel, message: string, detail: string | null): void {
  const entry: ConsoleBufferEntry = {
    id: nextId,
    timestampMs: clock(),
    level,
    message: truncate(message, MAX_MESSAGE_CHARS),
    detail: detail === null ? null : truncate(detail, MAX_MESSAGE_CHARS),
  };
  nextId += 1;
  entries = [...entries.slice(1 - MAX_CONSOLE_ENTRIES), entry];
  if (isPersistedLevel(level)) persistWarnings();
  notify();
}

/** Writes the newest warnings and errors to the slot; a full or blocked storage loses only this courtesy copy. */
function persistWarnings(): void {
  if (!storage) return;
  const kept = entries
    .filter((entry) => isPersistedLevel(entry.level))
    .slice(-MAX_PERSISTED_CONSOLE_ENTRIES);
  try {
    storage.setItem(PERSISTED_CONSOLE_KEY, JSON.stringify(kept));
  } catch {
    // Observation only.
  }
}

/** Warnings and errors are worth keeping across a reload; routine logs are not. */
function isPersistedLevel(value: unknown): value is ConsoleBufferLevel {
  return value === 'warn' || value === 'error' || value === 'unhandled';
}

/** One stored record back into an entry, or null when the slot holds something else (a hand edit, an older shape). */
function restoredEntry(record: unknown): ConsoleBufferEntry | null {
  if (!isRecord(record)) return null;
  const { timestampMs, level, message, detail } = record;
  if (typeof timestampMs !== 'number' || typeof message !== 'string') return null;
  if (!isPersistedLevel(level)) return null;
  const note = typeof detail === 'string' ? detail : null;
  return { id: 0, timestampMs, level, message: PREVIOUS_LOAD_PREFIX + message, detail: note };
}

/** Puts the previous page load's warnings and errors ahead of this load's entries, without rewriting the slot. */
function restorePreviousWarnings(): void {
  if (!storage) return;
  try {
    const stored: unknown = JSON.parse(storage.getItem(PERSISTED_CONSOLE_KEY) ?? '[]');
    if (!Array.isArray(stored)) return;
    const restored = stored
      .map(restoredEntry)
      .filter((entry): entry is ConsoleBufferEntry => entry !== null)
      .map((entry, index) => ({ ...entry, id: nextId + index }));
    nextId += restored.length;
    entries = [...restored, ...entries].slice(-MAX_CONSOLE_ENTRIES);
  } catch {
    // An unreadable slot is treated as empty.
  }
}

/** Capture one `console.*` call: args joined, Error stacks (and a fresh stack for `trace`) kept as detail. */
function captureArgs(level: ConsoleBufferLevel, args: readonly unknown[]): void {
  const seen = new Set<object>();
  const shown = applyFormatSpecifiers(args, (value) => serializeValue(value, 0, seen));
  const message = shown.map((arg) => serializeValue(arg, 0, seen)).join(' ');
  const firstError = args.find((arg) => arg instanceof Error);
  let detail: string | null = firstError instanceof Error ? errorDetail(firstError) : null;
  if (level === 'trace') {
    const stack = errorDetail(new Error('console.trace'));
    detail = detail === null ? stack : `${detail}\n${stack}`;
  }
  pushEntry(level, message === '' ? '(no arguments)' : message, detail);
}

/** Runs one observation unless another is running; observing must never throw into the page or re-enter itself. */
function observe(record: () => void): void {
  if (isCapturing) return;
  isCapturing = true;
  try {
    record();
  } catch {
    // Observation only.
  } finally {
    isCapturing = false;
  }
}

/**
 * Adds a line the app itself raises about something that went wrong (a failed update, a service
 * worker that would not register). It lands in the same buffer as the browser's own console and,
 * being a warning or error, survives the reload that often follows.
 */
export function recordConsoleNote(level: 'warn' | 'error', message: string): void {
  observe(() => {
    pushEntry(level, message, null);
  });
}

function reasonDetail(reason: unknown): { message: string; detail: string | null } {
  if (reason instanceof Error)
    return { message: `${reason.name}: ${reason.message}`, detail: errorDetail(reason) };
  return { message: serializeValue(reason, 0, new Set()), detail: null };
}

/**
 * Intercepts `log/info/warn/error/debug/trace` on the given console (the real one by
 * default), always calling through to the bound originals, and records uncaught
 * `error`/`unhandledrejection` events and failed resource loads from the given target when one is supplied
 * (the app entry passes `window` and `Date.now`). Idempotent: a second install
 * returns the same restore. The returned function uninstalls (used by tests; the
 * app installs once at startup).
 */
export function installConsoleBuffer(target: ConsoleBufferInstallTarget = {}): () => void {
  if (installedRestore) return installedRestore;
  const consoleLike: ConsoleLike = target.consoleLike ?? globalThis.console;
  clock = target.now ?? clock;
  storage = target.storage ?? null;
  restorePreviousWarnings();
  const errorTarget: ConsoleErrorTarget | null = target.errorTarget ?? null;
  const originals: Partial<Record<InterceptedLevel, ConsoleMethod>> = {};
  const boundOriginals: Partial<Record<InterceptedLevel, ConsoleMethod>> = {};
  for (const level of interceptedLevels) {
    originals[level] = consoleLike[level];
    boundOriginals[level] = consoleLike[level].bind(consoleLike);
  }

  const wrap =
    (level: InterceptedLevel): ConsoleMethod =>
    (...args: readonly unknown[]) => {
      const original = lookup(boundOriginals, level) ?? noop;
      if (isCapturing) {
        original(...args);
        return;
      }
      isCapturing = true;
      try {
        try {
          captureArgs(level, args);
        } catch {
          // Capture is diagnostic only; a hostile argument must never break the call itself.
        }
        original(...args);
      } finally {
        isCapturing = false;
      }
    };

  for (const level of interceptedLevels) consoleLike[level] = wrap(level);

  const onError = (event: ErrorEvent): void => {
    observe(() => {
      const location = `${event.filename}:${String(event.lineno)}:${String(event.colno)}`;
      const detail = event.error instanceof Error ? errorDetail(event.error) : `at ${location}`;
      pushEntry('unhandled', `${event.message} (at ${location})`, detail);
    });
  };
  const onUnhandledRejection = (event: PromiseRejectionEvent): void => {
    observe(() => {
      const { message, detail } = reasonDetail(event.reason);
      pushEntry('unhandled', `Unhandled promise rejection: ${message}`, detail);
    });
  };
  // A script, stylesheet or image that fails to load fires `error` on its element and never bubbles to `window`: only the capture phase sees it.
  const onResourceError = (event: Event): void => {
    const { target: failed } = event;
    if (!(failed instanceof Element)) return;
    observe(() => {
      pushEntry('error', `Failed to load ${describeResource(failed)}`, null);
    });
  };
  errorTarget?.addEventListener('error', onError);
  errorTarget?.addEventListener('error', onResourceError, true);
  errorTarget?.addEventListener('unhandledrejection', onUnhandledRejection);

  const restore = (): void => {
    for (const level of interceptedLevels) consoleLike[level] = lookup(originals, level) ?? noop;
    errorTarget?.removeEventListener('error', onError);
    errorTarget?.removeEventListener('error', onResourceError, true);
    errorTarget?.removeEventListener('unhandledrejection', onUnhandledRejection);
    storage = null;
    installedRestore = null;
  };
  installedRestore = restore;
  return restore;
}

/** The current buffer, oldest first; the same array instance until it changes. */
export function getConsoleBuffer(): readonly ConsoleBufferEntry[] {
  return entries;
}

export function subscribeConsoleBuffer(listener: () => void): () => void {
  listeners.add(listener);
  return (): void => {
    listeners.delete(listener);
  };
}

export function clearConsoleBuffer(): void {
  entries = [];
  storage?.removeItem(PERSISTED_CONSOLE_KEY);
  notify();
}

/** Display label for a level (`UNHANDLED` for uncaught errors and rejections). */
export function consoleLevelLabel(level: ConsoleBufferLevel): string {
  return level.toUpperCase();
}

/** One pasteable line (plus indented stack detail when present). */
export function formatConsoleLine(entry: ConsoleBufferEntry): string {
  const head = `${formatDebugTimestamp(entry.timestampMs)} [${consoleLevelLabel(entry.level)}] ${entry.message}`;
  return entry.detail === null ? head : `${head}\n${entry.detail.replace(/^/gm, '    ')}`;
}
