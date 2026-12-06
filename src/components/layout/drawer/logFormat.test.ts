import { describe, it, expect } from 'vitest';
import {
  formatContractExpiredEntries,
  formatLogEntry,
  type LogEntry,
  type RawLogEntry,
} from './logFormat';

describe('logFormat', () => {
  const createMockRawEntry = (overrides: Partial<RawLogEntry> = {}): RawLogEntry => ({
    timestampMs: Date.now(),
    fromPhase: 'STAR_SYSTEM_HUB',
    toPhase: 'STAR_SYSTEM_HUB',
    action: { type: 'TICK', payload: { deltaMs: 1000 } },
    ...overrides,
  });

  describe('formatLogEntry', () => {
    it('returns LogEntry with timestamp, phase, and message', () => {
      const timestampMs = new Date('2024-01-15T10:30:45.000Z').getTime();
      const entry = createMockRawEntry({
        timestampMs,
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'STAR_SYSTEM_HUB',
        action: { type: 'TICK', payload: { deltaMs: 1000 } },
      });

      const formatted = formatLogEntry(entry);

      expect(formatted.timestamp).toBe(timestampMs);
      expect(formatted.phase).toBe('STAR_SYSTEM_HUB → STAR_SYSTEM_HUB');
      expect(formatted.message).toBe('TICK'); // Unknown action type falls back to action type
    });

    it('formats phase transition correctly', () => {
      const entry = createMockRawEntry({
        fromPhase: 'STAR_SYSTEM_HUB',
        toPhase: 'IN_TRANSIT',
        action: { type: 'ENGAGE_WARP' },
      });

      const formatted = formatLogEntry(entry);

      expect(formatted.phase).toBe('STAR_SYSTEM_HUB → IN_TRANSIT');
    });

    it('uses action message builder for known actions', () => {
      const entry = createMockRawEntry({
        action: { type: 'ENGAGE_WARP' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Engaged warp drive');
    });

    it('formats SELECT_BODY action', () => {
      const entry = createMockRawEntry({
        action: { type: 'SELECT_BODY', payload: { bodyId: 'sol:p0' } },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Selected body sol:p0');
    });

    it('formats EXECUTE_TRADE BUY action', () => {
      const entry = createMockRawEntry({
        action: {
          type: 'EXECUTE_TRADE',
          payload: { direction: 'BUY', quantity: 100, symbol: 'Fe', price: 50 },
        },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('BUY 100 Fe');
    });

    it('formats EXECUTE_TRADE SELL action', () => {
      const entry = createMockRawEntry({
        action: {
          type: 'EXECUTE_TRADE',
          payload: { direction: 'SELL', quantity: 50, symbol: 'He', price: 30 },
        },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('SELL 50 He');
    });

    it('formats ADVANCE_MINING action', () => {
      const entry = createMockRawEntry({
        action: { type: 'ADVANCE_MINING', payload: { units: 10, elementSymbol: 'C' } },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Mined 10 C');
    });

    it('formats ENTER_SPACEPORT action', () => {
      const entry = createMockRawEntry({
        action: { type: 'ENTER_SPACEPORT' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Entered spaceport');
    });

    it('formats UNDOCK_TO_ORBIT action', () => {
      const entry = createMockRawEntry({
        action: { type: 'UNDOCK_TO_ORBIT' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Undocked to orbit');
    });

    it('formats LEAVE_MARKET action', () => {
      const entry = createMockRawEntry({
        action: { type: 'LEAVE_MARKET' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Left market');
    });

    it('formats TAKE_OFF action', () => {
      const entry = createMockRawEntry({
        action: { type: 'TAKE_OFF' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Take off');
    });

    it('formats BACK_TO_SYSTEM action', () => {
      const entry = createMockRawEntry({
        action: { type: 'BACK_TO_SYSTEM' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Returned to system');
    });

    it('formats APPROACH_LANDING action', () => {
      const entry = createMockRawEntry({
        action: { type: 'APPROACH_LANDING' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Approach landing');
    });

    it('formats ABORT_LANDING action', () => {
      const entry = createMockRawEntry({
        action: { type: 'ABORT_LANDING' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Aborted landing');
    });

    it('formats ACCEPT_TOW_RECOVERY action', () => {
      const entry = createMockRawEntry({
        action: { type: 'ACCEPT_TOW_RECOVERY' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Accepted tow recovery');
    });

    it('formats RESET_NEW_RUN action', () => {
      const entry = createMockRawEntry({
        action: { type: 'RESET_NEW_RUN' },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('New run started');
    });

    it('falls back to action type for unknown actions', () => {
      const entry = createMockRawEntry({
        action: { type: 'UNKNOWN_ACTION', payload: { foo: 'bar' } },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('UNKNOWN_ACTION');
    });

    it('handles undefined action', () => {
      const entry = createMockRawEntry({
        action: undefined,
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Transition');
    });

    it('handles missing payload gracefully', () => {
      const entry = createMockRawEntry({
        action: { type: 'SELECT_BODY', payload: undefined },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('Selected body ');
    });

    it('handles zero/empty payload values', () => {
      const entry = createMockRawEntry({
        action: {
          type: 'EXECUTE_TRADE',
          payload: { direction: 'BUY', quantity: 0, symbol: '', price: 0 },
        },
      });

      const formatted = formatLogEntry(entry);
      expect(formatted.message).toBe('BUY 0 ');
    });

    it('produces deterministic output for same input', () => {
      const entry = createMockRawEntry({
        timestampMs: 1705312245000,
        fromPhase: 'PHASE_A',
        toPhase: 'PHASE_B',
        action: { type: 'ENGAGE_WARP' },
      });

      const formatted1 = formatLogEntry(entry);
      const formatted2 = formatLogEntry(entry);

      expect(formatted1).toEqual(formatted2);
    });

    it('returns correct LogEntry structure', () => {
      const entry = createMockRawEntry();
      const formatted = formatLogEntry(entry);

      expect(formatted).toHaveProperty('timestamp');
      expect(formatted).toHaveProperty('phase');
      expect(formatted).toHaveProperty('message');
      expect(typeof formatted.timestamp).toBe('number');
      expect(typeof formatted.phase).toBe('string');
      expect(typeof formatted.message).toBe('string');
    });
  });
});

describe('probe log messages', () => {
  const base = {
    timestampMs: 1,
    fromPhase: 'STAR_SYSTEM_HUB',
    toPhase: 'STAR_SYSTEM_HUB',
  };
  const notice = {
    id: 'retired-p1',
    tierId: 'survey',
    direction: 'NE',
    systemsRevealedCount: 2,
    lastSystemId: 'sys-9',
    lastSystemName: 'Kepler',
    reason: 'dead_end',
  };

  it('formats BUY_PROBE and LAUNCH_PROBE', () => {
    expect(
      formatLogEntry({ ...base, action: { type: 'BUY_PROBE', payload: { tierId: 'recon' } } })
        .message
    ).toBe('Bought Recon Probe (45 CR)');
    expect(
      formatLogEntry({
        ...base,
        action: { type: 'LAUNCH_PROBE', payload: { tierId: 'survey', direction: 'SW' } },
      }).message
    ).toBe('Launched Survey Probe toward SW');
    expect(formatLogEntry({ ...base, action: { type: 'DISMISS_PROBE_NOTICE' } }).message).toBe(
      'Dismissed probe report'
    );
  });

  it('turns a probe retirement on a TICK into its report line', () => {
    const entry = formatLogEntry({
      ...base,
      action: { type: 'TICK', payload: {} },
      stateDiff: { latestRetiredProbeNotice: { prev: null, next: notice } },
    });
    expect(entry.message).toBe('Survey Probe (NE) lost contact at Kepler after mapping 2 systems.');
  });

  it('turns newly revealed systems on a TICK into a discovery milestone', () => {
    const entry = formatLogEntry({
      ...base,
      action: { type: 'TICK', payload: {} },
      stateDiff: { revealedNodeIds: { prev: ['sol', 'a'], next: ['sol', 'a', 'b', 'c'] } },
    });
    expect(entry.message).toBe('Probe charted 2 systems');
  });

  it('does not call a ship arrival a probe discovery', () => {
    const arrival = formatLogEntry({
      ...base,
      toPhase: 'SPACEPORT_WELCOME',
      action: { type: 'TICK', payload: {} },
      stateDiff: { revealedNodeIds: { prev: ['sol'], next: ['sol', 'a'] } },
    });
    expect(arrival.message).toBe('TICK');
    const moved = formatLogEntry({
      ...base,
      action: { type: 'TICK', payload: {} },
      stateDiff: {
        currentLocationId: { prev: 'sol', next: 'a' },
        revealedNodeIds: { prev: ['sol'], next: ['sol', 'a'] },
      },
    });
    expect(moved.message).toBe('TICK');
  });

  it('falls back to the action type when the diff has no probe milestone', () => {
    const plain = formatLogEntry({ ...base, action: { type: 'TICK' }, stateDiff: {} });
    expect(plain.message).toBe('TICK');
    const same = formatLogEntry({
      ...base,
      action: { type: 'TICK' },
      stateDiff: { revealedNodeIds: { prev: ['sol'], next: ['sol'] } },
    });
    expect(same.message).toBe('TICK');
    const odd = formatLogEntry({
      ...base,
      action: { type: 'TICK' },
      stateDiff: { revealedNodeIds: { prev: 'x', next: 'y' } },
    });
    expect(odd.message).toBe('TICK');
    const nonList = formatLogEntry({
      ...base,
      action: { type: 'TICK' },
      stateDiff: { revealedNodeIds: { prev: null, next: ['a'] } },
    });
    expect(nonList.message).toBe('Probe charted 1 system');
  });
});

describe('formatContractExpiredEntries', () => {
  const notice = (id: string, expiredAtTick: number) => ({ id, expiredAtTick });
  const raw = (diff?: { prev: unknown; next: unknown }): RawLogEntry => ({
    timestampMs: 1234,
    fromPhase: 'STAR_SYSTEM_HUB',
    toPhase: 'STAR_SYSTEM_HUB',
    action: undefined,
    stateDiff: diff ? { recentExpiredContracts: diff } : {},
  });

  it('emits one CONTRACT_EXPIRED entry per notice the transition added', () => {
    const entries = formatContractExpiredEntries(
      raw({ prev: [notice('a', 1)], next: [notice('a', 1), notice('b', 5)] }),
      (n) => `expired ${n.id}`
    );
    expect(entries).toEqual([
      { id: 'b@5', timestamp: 1234, kind: 'CONTRACT_EXPIRED', message: 'expired b' },
    ]);
  });

  it('treats a re-expired contract (same id, later tick) as new', () => {
    const entries = formatContractExpiredEntries(
      raw({ prev: [notice('a', 1)], next: [notice('a', 9)] }),
      (n) => n.id
    );
    expect(entries.map((e) => e.id)).toEqual(['a@9']);
  });

  it('ignores transitions that did not touch the notices (and malformed diffs)', () => {
    expect(formatContractExpiredEntries(raw(), (n) => n.id)).toEqual([]);
    expect(formatContractExpiredEntries({ timestampMs: 1 }, (n) => n.id)).toEqual([]);
    expect(formatContractExpiredEntries(raw({ prev: 'x', next: 'y' }), (n) => n.id)).toEqual([]);
  });
});
