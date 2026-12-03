import { describe, it, expect } from 'vitest';
import { createLogStorage, type LogEntry } from './logStorage';

function entry(seq: number): LogEntry {
  return {
    seq,
    timestampMs: seq * 1000,
    action: { type: 'TEST_ACTION' },
    fromPhase: 'STAR_SYSTEM_HUB',
    toPhase: 'STAR_SYSTEM_HUB',
    stateDiff: {},
  };
}

describe('logStorage ring buffer', () => {
  it('caps at 1,000 entries, evicting oldest first', () => {
    const storage = createLogStorage();
    for (let i = 1; i <= 1200; i++) {
      storage.appendEntry(entry(i));
    }
    const snapshot = storage.getLogSnapshotSync();
    expect(snapshot.entries).toHaveLength(1000);
    expect(snapshot.entries[0].seq).toBe(201);
    expect(snapshot.entries[999].seq).toBe(1200);
  });

  it('getLogSnapshotSync is synchronous and returns live mirror data', () => {
    const storage = createLogStorage();
    storage.appendEntry(entry(1));
    const snapshot = storage.getLogSnapshotSync();
    expect(snapshot.entries).toHaveLength(1);
    expect(snapshot.entries[0].seq).toBe(1);
    expect(snapshot.initialSnapshot).toBeNull();
  });

  it('resetBaseline replaces the initial snapshot', () => {
    const storage = createLogStorage();
    storage.resetBaseline({ gamePhase: 'SPACEPORT_WELCOME', credits: 100 });
    expect(storage.getLogSnapshotSync().initialSnapshot).toEqual({
      gamePhase: 'SPACEPORT_WELCOME',
      credits: 100,
    });
  });

  it('errors are capped at 50, evicting oldest first', () => {
    const storage = createLogStorage();
    for (let i = 1; i <= 70; i++) {
      storage.recordError(`error ${i}`);
    }
    const snapshot = storage.getLogSnapshotSync();
    expect(snapshot.errors).toHaveLength(50);
    expect(snapshot.errors[0].message).toBe('error 21');
    expect(snapshot.errors[49].message).toBe('error 70');
  });

  it('clearLogs empties entries, errors, and baseline', () => {
    const storage = createLogStorage();
    storage.appendEntry(entry(1));
    storage.recordError('boom');
    storage.resetBaseline({ gamePhase: 'SPACEPORT_WELCOME' });
    storage.clearLogs();
    const snapshot = storage.getLogSnapshotSync();
    expect(snapshot.entries).toHaveLength(0);
    expect(snapshot.errors).toHaveLength(0);
    expect(snapshot.initialSnapshot).toBeNull();
  });
});
