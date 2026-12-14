/**
 * In-app ring buffer for `console.*` and uncaught runtime errors.
 *
 * On a phone with no desktop Web Inspector attached, the only way to see what the
 * browser/JS runtime actually said is to keep it ourselves: installing the interceptor
 * binds each original `console` method once, captures a safely serialized copy of
 * every call (plus `window` `error`/`unhandledrejection` events, stack included) into
 * a bounded FIFO buffer, and always calls through to the original method. A re-entrancy
 * guard keeps capture (or a listener reacting to it) from recursing into the logger.
 * Nothing here touches game state; it only observes.
 */
import { formatDebugTimestamp } from './debugLog';
import { noop } from './noop';
import { lookup } from './records';

export type ConsoleBufferLevel =
  'log' | 'info' | 'warn' | 'error' | 'debug' | 'trace' | 'unhandled';

/** Level filter for the Console panel: `error` keeps errors+unhandled, `warn` adds warnings, `info` adds info/debug/log/trace detail lines. */
export type ConsoleBufferFilter = 'all' | 'error' | 'warn' | 'info';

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

export interface ConsoleBufferInstallTarget {
  readonly consoleLike?: ConsoleLike;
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
  notify();
}

/** Capture one `console.*` call: args joined, Error stacks (and a fresh stack for `trace`) kept as detail. */
function captureArgs(level: ConsoleBufferLevel, args: readonly unknown[]): void {
  const seen = new Set<object>();
  const message = args.map((arg) => serializeValue(arg, 0, seen)).join(' ');
  const firstError = args.find((arg) => arg instanceof Error);
  let detail: string | null = firstError instanceof Error ? errorDetail(firstError) : null;
  if (level === 'trace') {
    const stack = errorDetail(new Error('console.trace'));
    detail = detail === null ? stack : `${detail}\n${stack}`;
  }
  pushEntry(level, message === '' ? '(no arguments)' : message, detail);
}

function reasonDetail(reason: unknown): { message: string; detail: string | null } {
  if (reason instanceof Error)
    return { message: `${reason.name}: ${reason.message}`, detail: errorDetail(reason) };
  return { message: serializeValue(reason, 0, new Set()), detail: null };
}

/**
 * Intercepts `log/info/warn/error/debug/trace` on the given console (the real one by
 * default), always calling through to the bound originals, and records uncaught
 * `error`/`unhandledrejection` events from the given target when one is supplied
 * (the app entry passes `window` and `Date.now`). Idempotent: a second install
 * returns the same restore. The returned function uninstalls (used by tests; the
 * app installs once at startup).
 */
export function installConsoleBuffer(target: ConsoleBufferInstallTarget = {}): () => void {
  if (installedRestore) return installedRestore;
  const consoleLike: ConsoleLike = target.consoleLike ?? globalThis.console;
  clock = target.now ?? clock;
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
    if (isCapturing) return;
    isCapturing = true;
    try {
      const location = `${event.filename}:${String(event.lineno)}:${String(event.colno)}`;
      const detail = event.error instanceof Error ? errorDetail(event.error) : `at ${location}`;
      pushEntry('unhandled', `${event.message} (at ${location})`, detail);
    } catch {
      // Observation only.
    } finally {
      isCapturing = false;
    }
  };
  const onUnhandledRejection = (event: PromiseRejectionEvent): void => {
    if (isCapturing) return;
    isCapturing = true;
    try {
      const { message, detail } = reasonDetail(event.reason);
      pushEntry('unhandled', `Unhandled promise rejection: ${message}`, detail);
    } catch {
      // Observation only.
    } finally {
      isCapturing = false;
    }
  };
  errorTarget?.addEventListener('error', onError);
  errorTarget?.addEventListener('unhandledrejection', onUnhandledRejection);

  const restore = (): void => {
    for (const level of interceptedLevels) consoleLike[level] = lookup(originals, level) ?? noop;
    errorTarget?.removeEventListener('error', onError);
    errorTarget?.removeEventListener('unhandledrejection', onUnhandledRejection);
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
  notify();
}

const levelRank: Record<ConsoleBufferLevel, number> = {
  debug: 0,
  trace: 0,
  log: 1,
  info: 1,
  warn: 2,
  error: 3,
  unhandled: 3,
};

/** The entries matching a level filter, oldest first; `all` keeps every entry. */
export function filterConsoleBuffer(
  buffer: readonly ConsoleBufferEntry[],
  filter: ConsoleBufferFilter
): readonly ConsoleBufferEntry[] {
  if (filter === 'all') return buffer;
  const minimum = levelRank[filter];
  return buffer.filter((entry) => levelRank[entry.level] >= minimum);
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

/** The whole (filtered) buffer as pasteable text, oldest entry first. */
export function consoleBufferToText(buffer: readonly ConsoleBufferEntry[]): string {
  return buffer.map(formatConsoleLine).join('\n');
}
