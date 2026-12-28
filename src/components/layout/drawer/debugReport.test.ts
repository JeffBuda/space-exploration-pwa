import { describe, expect, it } from 'vitest';
import type { ConsoleBufferEntry } from '@/lib/consoleBuffer';
import type { DebugLogEntry } from '@/lib/debugLog';
import { debugReportText, filteredLogCopyText } from './logFormat';

const at = new Date(2026, 11, 28, 16, 51, 8, 0).getTime();

const debugLines: DebugLogEntry[] = [
  {
    id: 1,
    timestampMs: at + 500,
    label: 'voice-api',
    text: 'seq=1 hook mounted',
    category: 'voice',
  },
  { id: 2, timestampMs: at + 3000, label: 'StarBot', text: 'planned', category: 'starbot' },
];

const consoleLines: ConsoleBufferEntry[] = [
  { id: 1, timestampMs: at, level: 'warn', message: 'early warning', detail: null },
  {
    id: 2,
    timestampMs: at + 500,
    level: 'error',
    message: 'Importing a module script failed.',
    detail: 'stack line',
  },
];

const copy = (debugFilter: 'all' | 'voice') =>
  filteredLogCopyText({
    filter: 'debug',
    debugFilter,
    logEntries: [],
    financialLedger: [],
    debugEntries: debugLines,
    consoleEntries: consoleLines,
  });

describe('debugReportText', () => {
  it('interleaves probe lines and console entries by time, probe line first on a tie', () => {
    const lines = debugReportText(debugLines, consoleLines).split('\n');
    expect(lines[0]).toContain('[WARN] early warning');
    expect(lines[1]).toContain('[voice-api] seq=1 hook mounted');
    expect(lines[2]).toContain('[ERROR] Importing a module script failed.');
    expect(lines[3]).toBe('    stack line');
    expect(lines[4]).toContain('[StarBot] planned');
  });

  it('is empty when nothing was logged', () => {
    expect(debugReportText([], [])).toBe('');
  });
});

describe('Copy Logs on the Debug view', () => {
  it('carries the console and errors with All logs, which is what a bug report needs', () => {
    expect(copy('all')).toContain('Importing a module script failed.');
    expect(copy('all')).toContain('hook mounted');
  });

  it('stays narrowed to the chosen probe otherwise', () => {
    expect(copy('voice')).toContain('hook mounted');
    expect(copy('voice')).not.toContain('Importing a module script failed.');
    expect(copy('voice')).not.toContain('planned');
  });

  it('copies the probe lines alone when no console was captured', () => {
    const text = filteredLogCopyText({
      filter: 'debug',
      debugFilter: 'all',
      logEntries: [],
      financialLedger: [],
      debugEntries: debugLines,
    });
    expect(text.split('\n')).toHaveLength(2);
  });
});
