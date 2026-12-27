import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { buildDebugHost, changeOf } from './debugHostData';
import type { DebugLogEntry } from './debugLog';
import type { LogEntry } from './logStorage';

const AT = new Date(2026, 11, 11, 15, 5, 7, 9).getTime();

const entry = (action: unknown, from = 'STAR_SYSTEM_HUB', to = 'STAR_SYSTEM_HUB'): LogEntry => ({
  seq: 4,
  timestampMs: AT,
  action,
  fromPhase: from,
  toPhase: to,
  stateDiff: {},
});

const sources = (actionLog: readonly LogEntry[], debugLog: readonly DebugLogEntry[] = []) => ({
  appVersion: '1.2.3',
  device: null,
  debugLog,
  actionLog,
  snapshots: [],
  lastChange: null,
});

describe('buildDebugHost', () => {
  it('writes each engine action as a type, a short payload and the phases it moved through', () => {
    const host = buildDebugHost(
      sources([
        entry({ type: 'MINE_START', payload: { bodyId: 'earth' } }),
        entry({ type: 'DEPART' }, 'STAR_SYSTEM_HUB', 'IN_TRANSIT'),
      ])
    );
    expect(host.actions[0]).toEqual({
      seq: 4,
      at: '15:05:07.009',
      type: 'MINE_START',
      detail: '{"bodyId":"earth"}',
      phases: 'STAR_SYSTEM_HUB',
    });
    expect(host.actions[1]).toMatchObject({
      type: 'DEPART',
      detail: '',
      phases: 'STAR_SYSTEM_HUB>IN_TRANSIT',
    });
  });

  it('cuts a long payload, and reads an action it does not know as unknown', () => {
    const host = buildDebugHost(
      sources([
        entry({ type: 'X', payload: { text: 'y'.repeat(200) } }),
        entry('oops'),
        entry({ type: 3 }),
      ])
    );
    expect(host.actions[0]?.detail).toHaveLength(81);
    expect(host.actions[0]?.detail.endsWith('…')).toBe(true);
    expect(host.actions[1]?.type).toBe('unknown');
    expect(host.actions[2]?.type).toBe('unknown');
  });

  it('writes each Debug log line with its time and category', () => {
    const host = buildDebugHost(
      sources(
        [],
        [
          { id: 1, timestampMs: AT, label: 'voice-api', text: 'start' },
          { id: 2, timestampMs: AT, label: 'StarBot', text: 'audit', category: 'starbot' },
        ]
      )
    );
    expect(host.log).toEqual([
      { id: 1, at: '15:05:07.009', label: 'voice-api', category: 'voice', text: 'start' },
      { id: 2, at: '15:05:07.009', label: 'StarBot', category: 'starbot', text: 'audit' },
    ]);
    expect(host.appVersion).toBe('1.2.3');
  });
});

describe('changeOf', () => {
  it('keeps the two states and the types of the actions that made the change', () => {
    const before = createInitialGameState('a');
    const after = { ...before, credits: 5 };
    const change = changeOf('set credits 5', before, after, [
      { type: 'DEBUG_SET_CREDITS', payload: { credits: 5 } },
    ]);
    expect(change).toEqual({
      line: 'set credits 5',
      before,
      after,
      actions: ['DEBUG_SET_CREDITS'],
    });
  });
});
