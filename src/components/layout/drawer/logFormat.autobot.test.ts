import { describe, expect, it } from 'vitest';
import { buildLogEntries } from '@/app/viewModels';
import type { LogEntry as StoredEntry } from '@/lib/logStorage';
import { dropRepeatedAutoBotHolds } from './logAutobot';
import { formatLogEntry, type LogNames, type RawLogEntry } from './logFormat';

const NAMES: LogNames = {
  system: (id) => ({ sol: 'Sol', vega: 'Vega' })[id] ?? id,
  body: (id) => ({ 'sol:p0': 'Earth' })[id] ?? id,
  lane: (id) => id,
};

const CONTEXT = {
  locationId: 'sol',
  selectedBodyId: null,
  hopFromId: null,
  hopToId: null,
  energy: 86.6,
  credits: 95,
};

const entry = (
  type: string,
  payload: Record<string, unknown>,
  overrides: Partial<RawLogEntry> = {}
): RawLogEntry => ({
  timestampMs: 1_000,
  fromPhase: 'STAR_SYSTEM_HUB',
  toPhase: 'STAR_SYSTEM_HUB',
  action: { type, payload },
  context: CONTEXT,
  stateDiff: { autobot: { prev: {}, next: {} } },
  ...overrides,
});

const line = (raw: RawLogEntry): string | undefined => formatLogEntry(raw, NAMES)?.message;

describe('AutoBot log lines', () => {
  it('files every AutoBot action under the AutoBot category', () => {
    for (const type of [
      'START_AUTOBOT_CHARTER',
      'UPDATE_AUTOBOT_ORDERS',
      'SET_AUTOBOT_MODE',
      'RECORD_AUTOBOT_STEP',
    ]) {
      expect(formatLogEntry(entry(type, {}), NAMES)?.category).toBe('autobot');
    }
  });

  it('names the exact game action, its target and the reason, with the telemetry', () => {
    const warp = entry('RECORD_AUTOBOT_STEP', {
      actionType: 'ENGAGE_WARP',
      target: 'vega',
      reason: 'Warping to Vega',
    });
    expect(line(warp)).toBe('Sent ENGAGE_WARP → Vega: Warping to Vega (Sol · 86 EN · 95 CR)');
    const select = entry('RECORD_AUTOBOT_STEP', {
      actionType: 'SELECT_BODY',
      target: 'sol:p0',
      reason: 'Orbiting Earth',
    });
    expect(line(select)).toBe('Sent SELECT_BODY → Earth: Orbiting Earth (Sol · 86 EN · 95 CR)');
  });

  it('words a hold, and a step with no target', () => {
    expect(line(entry('RECORD_AUTOBOT_STEP', { actionType: null, reason: 'Waiting' }))).toBe(
      'Holding: Waiting (Sol · 86 EN · 95 CR)'
    );
    expect(line(entry('RECORD_AUTOBOT_STEP', { actionType: 'CLEAR_ROUTE', reason: 'Stale' }))).toBe(
      'Sent CLEAR_ROUTE: Stale (Sol · 86 EN · 95 CR)'
    );
  });

  it('reads the place from the entry alone when the old entry has no telemetry', () => {
    const old = entry(
      'RECORD_AUTOBOT_STEP',
      { actionType: null, reason: 'Waiting' },
      { context: { ...CONTEXT, energy: undefined, credits: undefined } }
    );
    expect(line(old)).toBe('Holding: Waiting (Sol)');
    expect(line({ ...old, context: undefined })).toBe('Holding: Waiting');
  });

  it('describes a started charter from the charter it produced', () => {
    const started = entry(
      'START_AUTOBOT_CHARTER',
      { objective: 'SURVEY_SYSTEMS' },
      {
        stateDiff: {
          autobot: { prev: {}, next: { targetSystemCount: 3, orders: { minEnergyReserve: 20 } } },
        },
      }
    );
    expect(line(started)).toBe(
      'Charter started: survey systems, 3 systems, keeping 20 EN in reserve (Sol · 86 EN · 95 CR)'
    );
    const route = entry(
      'START_AUTOBOT_CHARTER',
      { objective: 'ROUTE_AND_SCAN', targetSystemId: 'vega' },
      {
        stateDiff: {
          autobot: { prev: {}, next: { targetSystemCount: 3, orders: { minEnergyReserve: 25 } } },
        },
      }
    );
    expect(line(route)).toContain('route and scan Vega, keeping 25 EN in reserve');
    expect(line(entry('START_AUTOBOT_CHARTER', {}, { stateDiff: {} }))).toBe(
      'Could not start a charter (Sol · 86 EN · 95 CR)'
    );
  });

  it('lists the orders that changed', () => {
    const orders = entry('UPDATE_AUTOBOT_ORDERS', {
      minEnergyReserve: 25,
      stopOnSafeBody: true,
      bodyFilter: 'PLANETS_ONLY',
      scanSystems: false,
      scanBodies: true,
      stopOnUnsafeBody: false,
      maxHops: 4,
    });
    expect(line(orders)).toBe(
      'Standing orders: keep 25 EN in reserve, system scans off, body scans on, planets only, stop on safe bodies on, stop on unsafe bodies off, at most 4 hops (Sol · 86 EN · 95 CR)'
    );
    expect(line(entry('UPDATE_AUTOBOT_ORDERS', { bodyFilter: 'ALL' }))).toContain('all bodies');
    expect(line(entry('UPDATE_AUTOBOT_ORDERS', { allowMinigameD100: true }))).toContain(
      'd100 assist on minigames on'
    );
    expect(line(entry('UPDATE_AUTOBOT_ORDERS', { minEnergyReserve: 25 }, { stateDiff: {} }))).toBe(
      'Standing orders unchanged (Sol · 86 EN · 95 CR)'
    );
  });

  it('says why the mode moved, and when a change was ignored', () => {
    const paused = entry('SET_AUTOBOT_MODE', { mode: 'PAUSED', reason: 'Manual helm required' });
    expect(line(paused)).toBe('Mode → PAUSED: Manual helm required (Sol · 86 EN · 95 CR)');
    const ignored = entry(
      'SET_AUTOBOT_MODE',
      { mode: 'ACTIVE', reason: 'Resumed' },
      { stateDiff: {} }
    );
    expect(line(ignored)).toBe('Mode change to ACTIVE ignored: Resumed (Sol · 86 EN · 95 CR)');
  });
});

describe('AutoBot hold suppression in the Log', () => {
  const hold = (reason: string, seq: number): RawLogEntry =>
    entry('RECORD_AUTOBOT_STEP', { actionType: null, reason }, { seq });
  const step = (seq: number): RawLogEntry =>
    entry(
      'RECORD_AUTOBOT_STEP',
      { actionType: 'SELECT_BODY', target: 'sol:p0', reason: 'Go' },
      { seq }
    );
  const seqs = (entries: readonly RawLogEntry[]): (number | undefined)[] =>
    entries.map((e) => e.seq);

  it('keeps one line for a hold repeated back to back', () => {
    const kept = dropRepeatedAutoBotHolds([hold('A', 1), hold('A', 2), hold('A', 3)]);
    expect(seqs(kept)).toEqual([1]);
  });

  it('keeps a hold again after a step, and a different hold reason', () => {
    expect(seqs(dropRepeatedAutoBotHolds([hold('A', 1), step(2), hold('A', 3)]))).toEqual([
      1, 2, 3,
    ]);
    expect(seqs(dropRepeatedAutoBotHolds([hold('A', 1), hold('B', 2)]))).toEqual([1, 2]);
  });

  it('looks past game entries between two identical holds', () => {
    const between = entry('TOGGLE_SYSTEM_MENU', {}, { seq: 2 });
    expect(seqs(dropRepeatedAutoBotHolds([hold('A', 1), between, hold('A', 3)]))).toEqual([1, 2]);
  });

  it('applies when the Log is built from stored entries', () => {
    const stored = (seq: number): StoredEntry => ({
      seq,
      timestampMs: seq,
      action: { type: 'RECORD_AUTOBOT_STEP', payload: { actionType: null, reason: 'Charging' } },
      fromPhase: 'STAR_SYSTEM_HUB',
      toPhase: 'STAR_SYSTEM_HUB',
      stateDiff: { autobot: { prev: {}, next: {} } },
    });
    expect(buildLogEntries([stored(1), stored(2), stored(3)], NAMES)).toHaveLength(1);
  });
});
