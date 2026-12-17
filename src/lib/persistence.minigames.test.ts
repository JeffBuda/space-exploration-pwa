import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { MINIGAME_DEFS } from '@/minigames';
import { exportSave, importSave } from './persistence';

const EVERY_PHASE: Readonly<Record<GamePhase, true>> = {
  INSTALL_GATE: true,
  STAR_SYSTEM_HUB: true,
  SPACEPORT_WELCOME: true,
  SPACEPORT_MARKET: true,
  SPACEPORT_JOB_BOARD: true,
  SPACEPORT_BANK: true,
  IN_TRANSIT: true,
  PIRATE_LOSS: true,
  ORBITING_BODY: true,
  MINIGAME: true,
  LANDED_MINING: true,
  END_GAME: true,
};

const SAVED_AT = 1_700_000_000_000;
const base = createInitialGameState('a1-seed');

function load(patch: Record<string, unknown>) {
  const json = exportSave({ ...base, ...patch }, SAVED_AT);
  return importSave(json);
}

describe('every GamePhase survives a save and load', () => {
  const run = { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1 };
  it.each(Object.keys(EVERY_PHASE))('%s loads', (phase) => {
    const minigames = phase === 'MINIGAME' ? { ...base.minigames, active: run } : base.minigames;
    expect(load({ gamePhase: phase, minigames })?.state.gamePhase).toBe(phase);
  });
});

describe('a save from the removed descent phase loads back in orbit', () => {
  it('maps LANDING_APPROACH to ORBITING_BODY and drops the countdown', () => {
    const run = load({ gamePhase: 'LANDING_APPROACH', descentRemainingSeconds: 7 });
    expect(run?.state.gamePhase).toBe('ORBITING_BODY');
    expect('descentRemainingSeconds' in (run?.state ?? {})).toBe(false);
  });
});

describe('a save from the removed scan countdown loads at the scan offer', () => {
  it('drops scanRemainingSeconds and keeps the body unscanned', () => {
    const run = load({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: [],
      scanRemainingSeconds: 12,
    });
    expect(run?.state.gamePhase).toBe('ORBITING_BODY');
    expect('scanRemainingSeconds' in (run?.state ?? {})).toBe(false);
    expect(run?.state.scannedBodyIds).toEqual([]);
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
    const run = load({ gamePhase: 'MINIGAME', minigames: { ...base.minigames, active } });
    expect(run?.state.minigames.active).toEqual(active);
    expect(run?.state.gamePhase).toBe('MINIGAME');
  });

  it('keeps a course and a subject of strings and drops ones that are not', () => {
    const active = { kind: 'MINING_PROBE_LANDER', key: 'k', attempt: 1, context: 'c' };
    const withFields = (fields: Record<string, unknown>) =>
      load({
        gamePhase: 'MINING_PROBE_LANDER',
        minigames: { ...base.minigames, active: { ...active, ...fields } },
      })?.state.minigames.active;
    const good = { course: { kind: 'moon', safety: 'Unsafe' }, subject: 'body-1' };
    const traits = MINIGAME_DEFS.MINING_PROBE_LANDER.traits;
    expect(withFields(good)).toEqual({ ...active, ...good, traits });
    expect(withFields({ course: { kind: 4 }, subject: 7 })).toEqual({ ...active, traits });
    expect(withFields({ course: [1] })).toEqual({ ...active, traits });
  });

  it('keeps whole-number params and drops params that are not', () => {
    const active = { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1, context: 'c' };
    const withParams = (params: unknown) =>
      load({
        gamePhase: 'MINIGAME',
        minigames: { ...base.minigames, active: { ...active, params } },
      })?.state.minigames.active;
    expect(withParams({ tolerancePercent: 5 })).toEqual({
      ...active,
      params: { tolerancePercent: 5 },
    });
    expect(withParams({ tolerancePercent: 5.5 })).toEqual(active);
    expect(withParams('junk')).toEqual(active);
  });

  it('keeps well-formed traits and drops traits that are not', () => {
    const active = { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1, context: 'c' };
    const withTraits = (traits: unknown) =>
      load({
        gamePhase: 'MINIGAME',
        minigames: { ...base.minigames, active: { ...active, traits } },
      })?.state.minigames.active;
    const good = { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: true };
    expect(withTraits(good)).toEqual({ ...active, traits: good });
    expect(withTraits({ ...good, cadence: 'FAST' })).toEqual(active);
    expect(withTraits({ ...good, onBody: 'yes' })).toEqual(active);
    expect(withTraits(7)).toEqual(active);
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

describe('the debug tuning is saved, defaulted and repaired', () => {
  it('round-trips the overrides, the tuned flag and the debug-command flag', () => {
    const debug = {
      minigameTuning: { SIGNAL_JAMMER: { tolerancePercent: 40 } },
      tuned: true,
      commandUsed: true,
    };
    expect(load({ debug })?.state.debug).toEqual(debug);
  });

  it('gives a save from before the debug state the untuned default', () => {
    const { debug: _debug, ...old } = base;
    const run = importSave(exportSave(old as typeof base, SAVED_AT));
    expect(run?.state.debug).toEqual({ minigameTuning: {}, tuned: false, commandUsed: false });
  });

  it('counts a save tuned before the flag existed as a debug run', () => {
    const debug = { minigameTuning: { SIGNAL_JAMMER: { tolerancePercent: 40 } }, tuned: true };
    expect(load({ debug })?.state.debug.commandUsed).toBe(true);
  });

  it('keeps a saved debug-command flag, so a reload still discloses it', () => {
    const debug = { minigameTuning: {}, tuned: false, commandUsed: true };
    expect(load({ debug })?.state.debug.commandUsed).toBe(true);
  });

  it('replaces a debug block that is not an object', () => {
    expect(load({ debug: 7 })?.state.debug).toEqual({
      minigameTuning: {},
      tuned: false,
      commandUsed: false,
    });
    expect(load({ debug: { minigameTuning: [] } })?.state.debug.tuned).toBe(false);
    expect(
      load({ debug: { minigameTuning: [], commandUsed: 'yes' } })?.state.debug.commandUsed
    ).toBe(false);
  });

  it('drops unknown games and non-whole overrides, and recomputes tuned', () => {
    const debug = {
      minigameTuning: {
        FUTURE_GAME: { x: 1 },
        SIGNAL_JAMMER: { tolerancePercent: 12.5, other: 'x' },
        MINING_PROBE_LANDER: 'junk',
      },
      tuned: true,
    };
    expect(load({ debug })?.state.debug).toEqual({
      minigameTuning: { SIGNAL_JAMMER: {}, MINING_PROBE_LANDER: {} },
      tuned: false,
      commandUsed: false,
    });
  });

  it('recomputes a wrong tuned flag from the overrides', () => {
    const debug = { minigameTuning: { SIGNAL_JAMMER: { tolerancePercent: 40 } }, tuned: false };
    expect(load({ debug })?.state.debug.tuned).toBe(true);
  });
});

describe('a save made while the Jammer had its own phase moves onto MINIGAME', () => {
  const jammer = MINIGAME_DEFS.SIGNAL_JAMMER;
  const hop = { fromNodeId: 'sol', toNodeId: 'alpha', remainingSeconds: 40, energyCost: 5 };
  const ambushed = {
    key: 's::SIGNAL_JAMMER::sol>alpha::1',
    kind: 'SIGNAL_JAMMER',
    attempt: 1,
    context: 'sol>alpha',
  };
  const legacy = (patch: Record<string, unknown>) =>
    load({ gamePhase: 'PIRATE_ENCOUNTER', activeHop: hop, ...patch })?.state;

  it('turns the ambush phase and its run into MINIGAME and gives the run the Jammer traits', () => {
    const state = legacy({ minigames: { ...base.minigames, active: ambushed } });
    expect(state?.gamePhase).toBe('MINIGAME');
    expect(state?.minigames.active).toEqual({ ...ambushed, traits: jammer.traits });
    expect(state?.activeHop).toEqual(hop);
  });

  it('plays the migrated run: the reducer judges it with the oracle log', () => {
    const state = legacy({ minigames: { ...base.minigames, active: ambushed } });
    const active = state?.minigames.active;
    if (!state || !active) throw new Error('no migrated run');
    const log = jammer.solve(active.key, active);
    const held = gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log } });
    expect(held.gamePhase).toBe('MINIGAME');
    const next = gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(next.gamePhase).toBe('IN_TRANSIT');
    expect(next.minigames.active).toBeNull();
  });

  it('keeps traits a run already has', () => {
    const own = { ...jammer.traits, inTransitFamily: false };
    const state = legacy({
      minigames: { ...base.minigames, active: { ...ambushed, traits: own } },
    });
    expect(state?.minigames.active?.traits).toEqual(own);
  });

  it('sends an ambush phase with no run back to its hop', () => {
    const state = legacy({ minigames: base.minigames });
    expect(state?.gamePhase).toBe('IN_TRANSIT');
    expect(state?.minigames.active).toBeNull();
  });

  it('sends an ambush phase holding another game run back to its hop and drops that run', () => {
    const lander = { kind: 'MINING_PROBE_LANDER', key: 'k', attempt: 1 };
    const state = legacy({ minigames: { ...base.minigames, active: lander } });
    expect(state?.gamePhase).toBe('IN_TRANSIT');
    expect(state?.minigames.active).toBeNull();
  });

  it('returns a MINIGAME phase with no run to where the ship is', () => {
    const phaseOf = (patch: Record<string, unknown>) =>
      load({ gamePhase: 'MINIGAME', minigames: base.minigames, ...patch })?.state.gamePhase;
    expect(phaseOf({ activeHop: hop })).toBe('IN_TRANSIT');
    expect(phaseOf({ activeHop: null, selectedBodyId: 'sol-earth' })).toBe('ORBITING_BODY');
    expect(phaseOf({ activeHop: null, selectedBodyId: null })).toBe('STAR_SYSTEM_HUB');
  });
});

describe('a save made while the Lander had its own phase moves onto MINIGAME', () => {
  const lander = MINIGAME_DEFS.MINING_PROBE_LANDER;
  const landing = {
    key: 's::MINING_PROBE_LANDER::sol-earth::1',
    kind: 'MINING_PROBE_LANDER',
    attempt: 1,
    context: 'sol-earth',
    subject: 'sol-earth',
  };
  const legacy = (patch: Record<string, unknown>) =>
    load({ gamePhase: 'MINING_PROBE_LANDER', selectedBodyId: 'sol-earth', ...patch })?.state;

  it('turns the landing phase and its run into MINIGAME and gives the run the Lander traits', () => {
    const state = legacy({ minigames: { ...base.minigames, active: landing } });
    expect(state?.gamePhase).toBe('MINIGAME');
    expect(state?.minigames.active).toEqual({ ...landing, traits: lander.traits });
    expect(state?.selectedBodyId).toBe('sol-earth');
  });

  it('plays the migrated run: calling it off loses the probe and returns to orbit', () => {
    const state = legacy({ minigames: { ...base.minigames, active: landing } });
    const active = state?.minigames.active;
    if (!state || !active) throw new Error('no migrated run');
    const held = gameReducer(state, { type: 'MINIGAME_ABORT' });
    expect(held.gamePhase).toBe('MINIGAME');
    const next = gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(next.gamePhase).toBe('ORBITING_BODY');
    expect(next.minigames.active).toBeNull();
  });

  it('sends a landing phase with no run back to orbit', () => {
    const state = legacy({ minigames: base.minigames });
    expect(state?.gamePhase).toBe('ORBITING_BODY');
    expect(state?.minigames.active).toBeNull();
  });

  it('sends a landing phase holding another game run back to orbit and drops that run', () => {
    const jammer = { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1 };
    const state = legacy({ minigames: { ...base.minigames, active: jammer } });
    expect(state?.gamePhase).toBe('ORBITING_BODY');
    expect(state?.minigames.active).toBeNull();
  });
});

describe('a practice run in a save', () => {
  const run = { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1, context: 'sol>alpha' };
  const loaded = (practice: unknown) =>
    load({
      gamePhase: 'MINIGAME',
      minigames: { ...base.minigames, active: { ...run, practice } },
    })?.state.minigames.active;

  it('keeps the phase it will return to', () => {
    expect(loaded({ origin: 'IN_TRANSIT' })?.practice).toEqual({ origin: 'IN_TRANSIT' });
  });

  it('drops a practice mark that is not a record with a string origin', () => {
    expect(loaded({ origin: 4 })?.practice).toBeUndefined();
    expect(loaded('practice')?.practice).toBeUndefined();
  });
});
