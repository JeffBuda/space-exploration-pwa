import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { exportSave, importSave } from './persistence';

const EVERY_PHASE: Readonly<Record<GamePhase, true>> = {
  INSTALL_GATE: true,
  STAR_SYSTEM_HUB: true,
  SPACEPORT_WELCOME: true,
  SPACEPORT_MARKET: true,
  SPACEPORT_JOB_BOARD: true,
  IN_TRANSIT: true,
  PIRATE_ENCOUNTER: true,
  PIRATE_LOSS: true,
  ORBITING_BODY: true,
  LANDING_APPROACH: true,
  MINING_PROBE_LANDER: true,
  LANDED_MINING: true,
  CODEX_VICTORY: true,
};

const SAVED_AT = 1_700_000_000_000;
const base = createInitialGameState('a1-seed');

function load(patch: Record<string, unknown>) {
  const json = exportSave({ ...base, ...patch }, SAVED_AT);
  return importSave(json);
}

describe('every GamePhase survives a save and load', () => {
  it.each(Object.keys(EVERY_PHASE))('%s loads', (phase) => {
    expect(load({ gamePhase: phase })?.state.gamePhase).toBe(phase);
  });
});

describe('a known game with a broken active run is rejected', () => {
  it('rejects an active run without a key', () => {
    const active = { kind: 'SIGNAL_JAMMER', attempt: 1 };
    expect(load({ minigames: { ...base.minigames, active } })).toBeNull();
  });
});

describe('unknown or malformed minigame state is repaired, never fatal', () => {
  const lostRun = { kind: 'FUTURE_GAME', key: 'k', attempt: 1, context: 'c' };

  it('clears an active run of an unknown kind and leaves the ambush phase', () => {
    const run = load({
      gamePhase: 'PIRATE_ENCOUNTER',
      minigames: { ...base.minigames, active: lostRun },
    });
    expect(run?.state.minigames.active).toBeNull();
    expect(run?.state.gamePhase).toBe('IN_TRANSIT');
  });

  it('returns a lander run of an unknown kind to orbit', () => {
    const run = load({
      gamePhase: 'MINING_PROBE_LANDER',
      minigames: { ...base.minigames, active: lostRun },
    });
    expect(run?.state.gamePhase).toBe('ORBITING_BODY');
  });

  it('keeps a known active run untouched', () => {
    const active = { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 2, context: 'lane' };
    const run = load({ gamePhase: 'PIRATE_ENCOUNTER', minigames: { ...base.minigames, active } });
    expect(run?.state.minigames.active).toEqual(active);
    expect(run?.state.gamePhase).toBe('PIRATE_ENCOUNTER');
  });

  it('keeps a course and a subject of strings and drops ones that are not', () => {
    const active = { kind: 'MINING_PROBE_LANDER', key: 'k', attempt: 1, context: 'c' };
    const withFields = (fields: Record<string, unknown>) =>
      load({
        gamePhase: 'MINING_PROBE_LANDER',
        minigames: { ...base.minigames, active: { ...active, ...fields } },
      })?.state.minigames.active;
    const good = { course: { kind: 'moon', safety: 'Unsafe' }, subject: 'body-1' };
    expect(withFields(good)).toEqual({ ...active, ...good });
    expect(withFields({ course: { kind: 4 }, subject: 7 })).toEqual(active);
    expect(withFields({ course: [1] })).toEqual(active);
  });

  it('keeps whole-number params and drops params that are not', () => {
    const active = { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1, context: 'c' };
    const withParams = (params: unknown) =>
      load({
        gamePhase: 'PIRATE_ENCOUNTER',
        minigames: { ...base.minigames, active: { ...active, params } },
      })?.state.minigames.active;
    expect(withParams({ tolerancePercent: 5 })).toEqual({
      ...active,
      params: { tolerancePercent: 5 },
    });
    expect(withParams({ tolerancePercent: 5.5 })).toEqual(active);
    expect(withParams('junk')).toEqual(active);
  });

  it('drops a last result of an unknown kind and a bad attempts entry', () => {
    const run = load({
      minigames: {
        ...base.minigames,
        attempts: { 'SIGNAL_JAMMER::a': 2, 'SIGNAL_JAMMER::b': -1, 'SIGNAL_JAMMER::c': 1.5 },
        lastResult: { kind: 'FUTURE_GAME', context: 'c', won: true, finalMode: 'X' },
      },
    });
    expect(run?.state.minigames.attempts).toEqual({ 'SIGNAL_JAMMER::a': 2 });
    expect(run?.state.minigames.lastResult).toBeNull();
  });

  it('replaces a minigames block that is not an object', () => {
    const run = load({ minigames: 7 });
    expect(run?.state.minigames).toEqual({
      attempts: {},
      active: null,
      lastAssist: null,
    });
  });

  it('repairs a non-object lastAssist and a non-record attempts', () => {
    const run = load({ minigames: { active: null, attempts: [], lastAssist: 'x' } });
    expect(run?.state.minigames.attempts).toEqual({});
    expect(run?.state.minigames.lastAssist).toBeNull();
  });
});
