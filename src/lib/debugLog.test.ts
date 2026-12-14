import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_DEBUG_ENTRIES,
  appendDebugLog,
  clearDebugLog,
  debugEntryCategory,
  debugLogToText,
  filterDebugLog,
  formatDebugLine,
  formatDebugTimestamp,
  formatUnknownError,
  getDebugLog,
  subscribeDebugLog,
} from './debugLog';

beforeEach(() => {
  clearDebugLog();
});

describe('debug log store', () => {
  it('appends lines in order with increasing ids', () => {
    appendDebugLog('a', 'first', 1000);
    appendDebugLog('b', 'second', 2000);
    const log = getDebugLog();
    expect(log.map((e) => [e.label, e.text, e.timestampMs])).toEqual([
      ['a', 'first', 1000],
      ['b', 'second', 2000],
    ]);
    expect(log[1].id).toBeGreaterThan(log[0].id);
  });

  it('returns the same array until the log changes, as useSyncExternalStore needs', () => {
    appendDebugLog('a', 'x');
    expect(getDebugLog()).toBe(getDebugLog());
    const before = getDebugLog();
    appendDebugLog('a', 'y');
    expect(getDebugLog()).not.toBe(before);
  });

  it('notifies subscribers on append and clear, and stops after unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDebugLog(listener);
    appendDebugLog('a', 'x');
    clearDebugLog();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    appendDebugLog('a', 'y');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps only the newest lines once the cap is passed', () => {
    for (let i = 0; i < MAX_DEBUG_ENTRIES + 5; i += 1) appendDebugLog('n', String(i));
    const log = getDebugLog();
    expect(log).toHaveLength(MAX_DEBUG_ENTRIES);
    expect(log[0].text).toBe('5');
    expect(log.at(-1)?.text).toBe(String(MAX_DEBUG_ENTRIES + 4));
  });

  it('empties on clear', () => {
    appendDebugLog('a', 'x');
    clearDebugLog();
    expect(getDebugLog()).toEqual([]);
  });
});

describe('debug log categories', () => {
  it('keeps an explicit category and derives one from the label when absent', () => {
    appendDebugLog('voice-api', 's1 start', 1000, 'voice');
    appendDebugLog('vv.resize', 'vv 390x464', 2000);
    appendDebugLog('StarBot', '"help" -> help', 3000);
    appendDebugLog('voice-api', 'derived voice', 4000);
    appendDebugLog('mystery', 'unclassified', 5000);
    expect(getDebugLog().map(debugEntryCategory)).toEqual([
      'voice',
      'render',
      'starbot',
      'voice',
      'other',
    ]);
  });

  it('filters to one subcategory and keeps everything under all', () => {
    appendDebugLog('voice-api', 's1 start', 1000, 'voice');
    appendDebugLog('keyboard', 'open=true', 2000, 'render');
    appendDebugLog('StarBot', '"help" -> help', 3000, 'starbot');
    expect(filterDebugLog(getDebugLog(), 'all')).toHaveLength(3);
    expect(filterDebugLog(getDebugLog(), 'voice').map((e) => e.text)).toEqual(['s1 start']);
    expect(filterDebugLog(getDebugLog(), 'render').map((e) => e.text)).toEqual(['open=true']);
    expect(filterDebugLog(getDebugLog(), 'starbot').map((e) => e.text)).toEqual(['"help" -> help']);
    expect(filterDebugLog(getDebugLog(), 'other')).toEqual([]);
  });

  it('formats caught values of any type for exception log lines', () => {
    expect(formatUnknownError(new TypeError('boom'))).toBe('TypeError: boom');
    expect(formatUnknownError('plain')).toBe('plain');
    expect(formatUnknownError(42)).toBe('42');
  });
});

describe('debug log text', () => {
  const at = new Date(2026, 11, 11, 9, 5, 7, 42).getTime();

  it('stamps lines with local time to the millisecond', () => {
    expect(formatDebugTimestamp(at)).toBe('09:05:07.042');
  });

  it('formats a line as time, label and text', () => {
    expect(formatDebugLine({ id: 1, timestampMs: at, label: 'vv.resize', text: 'h=464' })).toBe(
      '09:05:07.042 [vv.resize] h=464'
    );
  });

  it('exports the whole log oldest first', () => {
    appendDebugLog('a', 'one', at);
    appendDebugLog('b', 'two', at + 1);
    expect(debugLogToText(getDebugLog())).toBe('09:05:07.042 [a] one\n09:05:07.043 [b] two');
  });
});
