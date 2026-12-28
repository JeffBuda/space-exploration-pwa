/**
 * Presentation helpers for the Debug tab's Console panel. They live apart from the capture
 * (`consoleBuffer.ts`), which loads at startup, so the app's first download does not carry them.
 */
import {
  formatConsoleLine,
  type ConsoleBufferEntry,
  type ConsoleBufferLevel,
} from './consoleBuffer';

/** Level filter for the Console panel: `error` keeps errors+unhandled, `warn` adds warnings, `info` adds info/debug/log/trace detail lines. */
export type ConsoleBufferFilter = 'all' | 'error' | 'warn' | 'info';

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

/** The whole (filtered) buffer as pasteable text, oldest entry first. */
export function consoleBufferToText(buffer: readonly ConsoleBufferEntry[]): string {
  return buffer.map(formatConsoleLine).join('\n');
}
