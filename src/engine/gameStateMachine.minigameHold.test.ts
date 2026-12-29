/**
 * A finished minigame run is held, not settled: the finishing action judges and parks the
 * result, and only `MINIGAME_ACKNOWLEDGE_RESULT` applies the outcome — exactly as the old
 * instant settle did, and exactly once.
 */
import { describe, expect, it } from 'vitest';
import { registryOf } from './engineEnv';
import { createGameReducer, createInitialGameState } from './gameStateMachine';
import { beginMinigame } from './gameStateMachine.minigames';
import type { GameAction, GameState } from './gameStateMachine.types';
import type { MinigameBinding } from './minigames/bind';
import { MINIGAME_DEFS } from '@/minigames';
import { FREE_FALL_LOG } from '@/test/lander';
import { deepFreeze } from '@/test/deepFreeze';
import { gameReducer } from '@/game/gameReducer';
import { isValidMinigamesState, withPirateDefaults } from '@/lib/saveMigrations';

const ACK: GameAction = { type: 'MINIGAME_ACKNOWLEDGE_RESULT' };
const hop = { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 60, energyCost: 5 };

function ambushed(seed: string): GameState {
  const base = createInitialGameState(seed);
  return gameReducer(deepFreeze({ ...base, gamePhase: 'IN_TRANSIT', activeHop: hop }), {
    type: 'TRIGGER_PIRATE_AMBUSH',
  });
}

/** An ambush whose run starts under Debug tuning of the Flip-a-Quark threshold. */
function ambushedTuned(seed: string, assistThresholdPercent: number): GameState {
  const base = createInitialGameState(seed);
  const tuned: GameState = {
    ...base,
    gamePhase: 'IN_TRANSIT',
    activeHop: hop,
    debug: {
      minigameTuning: { SIGNAL_JAMMER: { assistThresholdPercent } },
      tuned: true,
    },
  };
  return gameReducer(deepFreeze(tuned), { type: 'TRIGGER_PIRATE_AMBUSH' });
}

function ambushedWithRoll(want: boolean): GameState {
  for (let i = 0; i < 200; i += 1) {
    const state = ambushed(`hold-assist-${String(i)}`);
    const key = state.minigames.active?.key ?? '';
    if (MINIGAME_DEFS.SIGNAL_JAMMER.assistRoll(key).succeeded === want) return state;
  }
  throw new Error('test setup: no seed with the wanted assist roll');
}

const economyOf = (state: GameState) => ({
  credits: state.credits,
  currentEnergy: state.currentEnergy,
  cargo: state.cargo,
  milestones: state.milestones,
});

/** The held state: still on the minigame phase, run retained, nothing applied, no lastResult. */
function expectHeld(held: GameState, before: GameState): void {
  expect(held.gamePhase).toBe('MINIGAME');
  expect(held.minigames.active).toEqual(before.minigames.active);
  expect(held.minigames.pendingResult).not.toBeNull();
  expect(held.minigames.lastResult ?? null).toBeNull();
  expect(economyOf(held)).toEqual(economyOf(before));
}

describe('a held minigame result', () => {
  it('submit-win: held with nothing applied, then acknowledgement settles as before', () => {
    const state = ambushed('hold-submit-win');
    const active = state.minigames.active;
    if (!active) throw new Error('test setup: no active run');
    const held = gameReducer(state, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: MINIGAME_DEFS.SIGNAL_JAMMER.solve(active.key, active) },
    });
    expectHeld(held, state);
    expect(held.minigames.pendingResult?.result).toMatchObject({ won: true, finalMode: 'JAMMED' });
    const settled = gameReducer(held, ACK);
    expect(settled.gamePhase).toBe('IN_TRANSIT');
    expect(settled.minigames.active).toBeNull();
    expect(settled.minigames.pendingResult).toBeNull();
    expect(settled.minigames.lastResult).toEqual(held.minigames.pendingResult?.result);
    expect(settled.milestones.piratesEvadedCount).toBe(state.milestones.piratesEvadedCount + 1);
  });

  it('submit-lose: held, then acknowledgement goes to PIRATE_LOSS', () => {
    const state = ambushed('hold-submit-lose');
    const held = gameReducer(state, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: { steps: 0, events: [] } },
    });
    expectHeld(held, state);
    expect(held.minigames.pendingResult?.result.won).toBe(false);
    expect(held.minigames.pendingResult?.outcome.finalState).toBeUndefined();
    expect(held.minigames.pendingResult?.outcome.finalMode).toBe(
      held.minigames.pendingResult?.result.finalMode
    );
    const settled = gameReducer(held, ACK);
    expect(settled.gamePhase).toBe('PIRATE_LOSS');
    expect(settled.minigames.lastResult?.won).toBe(false);
  });

  it.each([
    ['assist-win', true],
    ['assist-lose', false],
  ])('%s: the roll is recorded at park, the outcome applies at acknowledgement', (_name, want) => {
    const state = ambushedWithRoll(want);
    const key = state.minigames.active?.key ?? '';
    const roll = MINIGAME_DEFS.SIGNAL_JAMMER.assistRoll(key);
    const held = gameReducer(state, { type: 'MINIGAME_ASSIST' });
    expectHeld(held, state);
    expect(held.minigames.lastAssist).toEqual(roll);
    expect(held.minigames.pendingResult?.result).toMatchObject({
      won: want,
      finalMode: 'ASSIST',
    });
    expect(held.minigames.pendingResult?.outcome.assisted).toBe(true);
    const settled = gameReducer(held, ACK);
    expect(settled.gamePhase).toBe(want ? 'IN_TRANSIT' : 'PIRATE_LOSS');
    expect(settled.minigames.lastAssist).toEqual(roll);
  });

  it('a tuned Flip-a-Quark threshold is the one the run rolls against', () => {
    const state = ambushedTuned('hold-assist-tuned', 1);
    const active = state.minigames.active;
    if (!active) throw new Error('test setup: no active run');
    expect(active.params?.assistThresholdPercent).toBe(1);
    const held = gameReducer(state, { type: 'MINIGAME_ASSIST' });
    expectHeld(held, state);
    expect(held.minigames.lastAssist).toEqual({
      roll: MINIGAME_DEFS.SIGNAL_JAMMER.assistRoll(active.key).roll,
      threshold: 1,
      succeeded: true,
    });
    expect(held.minigames.pendingResult?.result).toMatchObject({ won: true, finalMode: 'ASSIST' });
  });

  it('an old save whose run carries no threshold param rolls at the default', () => {
    const state = ambushedWithRoll(true);
    const active = state.minigames.active;
    if (!active) throw new Error('test setup: no active run');
    const legacy: GameState = {
      ...state,
      minigames: {
        ...state.minigames,
        active: { ...active, params: { tolerancePercent: 25 } },
      },
    };
    const held = gameReducer(legacy, { type: 'MINIGAME_ASSIST' });
    expect(held.minigames.lastAssist).toEqual(MINIGAME_DEFS.SIGNAL_JAMMER.assistRoll(active.key));
    expect(held.minigames.pendingResult?.result.won).toBe(true);
  });

  it.each(['MINIGAME_ABORT', 'PIRATE_BREACH'] as const)(
    '%s holds the abandoned loss until acknowledged',
    (type) => {
      const state = ambushed('hold-abort');
      const held = gameReducer(state, { type });
      expectHeld(held, state);
      expect(held.minigames.pendingResult?.result).toMatchObject({
        won: false,
        finalMode: 'ABANDONED',
      });
      expect(gameReducer(held, ACK).gamePhase).toBe('PIRATE_LOSS');
    }
  );

  it('fault→assist: a throwing judge parks the d100 result identically', () => {
    const jammer: MinigameBinding = {
      ...MINIGAME_DEFS.SIGNAL_JAMMER,
      judge: () => {
        throw new Error('a game bug');
      },
    };
    const fragile = createGameReducer({
      minigames: registryOf({ ...MINIGAME_DEFS, SIGNAL_JAMMER: jammer }),
    });
    const state = ambushed('hold-fault');
    const held = fragile(state, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: { steps: 0, events: [] } },
    });
    expectHeld(held, state);
    expect(held.minigames.pendingResult?.result.finalMode).toBe('FAULT');
    expect(held.minigames.lastAssist?.succeeded).toBe(held.minigames.pendingResult?.result.won);
    const settled = fragile(held, ACK);
    expect(settled.gamePhase).toBe(
      held.minigames.pendingResult?.result.won ? 'IN_TRANSIT' : 'PIRATE_LOSS'
    );
    expect(settled.minigames.lastResult?.finalMode).toBe('FAULT');
    expect(settled.minigames.pendingResult).toBeNull();
  });

  it('a played Cargo Snag win grants nothing while held, and grants from the played final state on acknowledgement', () => {
    const atPort = {
      ...createInitialGameState('hold-cargo'),
      gamePhase: 'SPACEPORT_WELCOME' as const,
      credits: 500,
      cargo: { Fe: 1 },
    };
    const live = gameReducer(atPort, { type: 'START_MINIGAME', payload: { kind: 'CARGO_SNAG' } });
    const active = live.minigames.active;
    if (!active) throw new Error('test setup: no active run');
    const held = gameReducer(live, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: MINIGAME_DEFS.CARGO_SNAG.solve(active.key, active) },
    });
    expectHeld(held, live);
    expect(held.minigames.pendingResult?.outcome.finalState).toBeDefined();
    const settled = gameReducer(held, ACK);
    expect(settled.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(settled.cargo).not.toEqual(held.cargo);
    expect(Object.values(settled.cargo).reduce((sum, qty) => sum + qty, 0)).toBeGreaterThan(1);
  });

  it('while held, further finishing actions are inert and cannot re-judge the run', () => {
    const state = ambushed('hold-inert');
    const held = gameReducer(state, { type: 'MINIGAME_ABORT' });
    const active = state.minigames.active;
    if (!active) throw new Error('test setup: no active run');
    const winLog = MINIGAME_DEFS.SIGNAL_JAMMER.solve(active.key, active);
    expect(gameReducer(held, { type: 'MINIGAME_SUBMIT', payload: { log: winLog } })).toBe(held);
    expect(gameReducer(held, { type: 'MINIGAME_ASSIST' })).toBe(held);
    expect(gameReducer(held, { type: 'MINIGAME_ABORT' })).toBe(held);
    expect(gameReducer(held, { type: 'PIRATE_BREACH' })).toBe(held);
    expect(gameReducer(held, ACK).minigames.lastResult?.won).toBe(false);
  });

  it('acknowledge without a held result, and a second acknowledge, return the identical state', () => {
    const state = ambushed('hold-double-ack');
    expect(gameReducer(state, ACK)).toBe(state);
    const settled = gameReducer(gameReducer(state, { type: 'MINIGAME_ABORT' }), ACK);
    expect(gameReducer(settled, ACK)).toBe(settled);
  });

  it('beginning a new minigame clears the held result', () => {
    const state = ambushed('hold-begin-clears');
    const held = gameReducer(state, { type: 'MINIGAME_ABORT' });
    expect(held.minigames.pendingResult).not.toBeNull();
    const begun = beginMinigame({ minigames: registryOf(MINIGAME_DEFS) }, held, 'SIGNAL_JAMMER');
    expect(begun.minigames.pendingResult).toBeNull();
    expect(begun.minigames.lastResult).toBeNull();
    expect(begun.minigames.lastAssist).toBeNull();
  });

  it('a held result survives a JSON round-trip (a save) and still applies exactly once', () => {
    const state = ambushed('hold-json');
    const held = gameReducer(state, { type: 'MINIGAME_ABORT' });
    const revived = JSON.parse(JSON.stringify(held)) as GameState;
    expect(revived.minigames.pendingResult).toEqual(held.minigames.pendingResult);
    const settled = gameReducer(revived, ACK);
    expect(settled.gamePhase).toBe('PIRATE_LOSS');
    expect(gameReducer(settled, ACK)).toBe(settled);
  });

  it('an absent pendingResult (an older save) loads as nothing held', () => {
    const state = ambushed('hold-legacy');
    const legacy: GameState = {
      ...state,
      minigames: {
        attempts: state.minigames.attempts,
        active: state.minigames.active,
        lastAssist: null,
      },
    };
    expect(legacy.minigames.pendingResult).toBeUndefined();
    expect(gameReducer(legacy, ACK)).toBe(legacy);
  });

  it('a save migration keeps a known held result, drops an unknown or orphaned one, and leaves an absent one absent', () => {
    const kinds: ReadonlySet<string> = new Set(Object.keys(MINIGAME_DEFS));
    const state = ambushed('hold-migration');
    const held = gameReducer(state, { type: 'MINIGAME_ABORT' });
    const saved = JSON.parse(JSON.stringify(held)) as GameState;
    const kept = withPirateDefaults(saved, kinds) as GameState;
    expect(kept.minigames.pendingResult).toEqual(held.minigames.pendingResult);
    expect(isValidMinigamesState(kept.minigames, kinds)).toBe(true);

    const unknownKind = {
      ...saved,
      minigames: {
        ...saved.minigames,
        pendingResult: {
          result: { kind: 'NOPE', won: false, finalMode: 'ABANDONED' },
          outcome: {},
        },
      },
    };
    expect(
      (withPirateDefaults(unknownKind, kinds) as GameState).minigames.pendingResult
    ).toBeNull();

    const orphaned = { ...saved, minigames: { ...saved.minigames, active: null } };
    const repaired = withPirateDefaults(orphaned, kinds) as GameState;
    expect(repaired.minigames.pendingResult).toBeNull();
    expect(repaired.gamePhase).not.toBe('MINIGAME');
    expect(isValidMinigamesState(orphaned.minigames, kinds)).toBe(false);

    const legacy = {
      ...state,
      minigames: { attempts: {}, active: state.minigames.active, lastAssist: null },
    };
    const loaded = withPirateDefaults(legacy, kinds) as GameState;
    expect(loaded.minigames.pendingResult).toBeUndefined();
    expect(loaded.minigames.active?.kind).toBe('SIGNAL_JAMMER');
  });

  it.each([
    [
      'submit-win',
      (state: GameState): GameAction => {
        const active = state.minigames.active;
        if (!active) throw new Error('test setup: no active run');
        return {
          type: 'MINIGAME_SUBMIT',
          payload: { log: MINIGAME_DEFS[active.kind].solve(active.key, active) },
        };
      },
    ],
    [
      'submit-lose',
      (): GameAction => ({ type: 'MINIGAME_SUBMIT', payload: { log: FREE_FALL_LOG } }),
    ],
    ['assist', (): GameAction => ({ type: 'MINIGAME_ASSIST' })],
    ['abort', (): GameAction => ({ type: 'MINIGAME_ABORT' })],
  ])(
    'practice %s: held in phase, then acknowledgement returns to the origin applying nothing',
    (_name, finish) => {
      const base = {
        ...createInitialGameState('hold-practice'),
        gamePhase: 'STAR_SYSTEM_HUB' as const,
        credits: 120,
        cargo: { Fe: 3 },
      };
      const live = gameReducer(base, {
        type: 'DEBUG_START_MINIGAME',
        payload: { kind: 'SIGNAL_JAMMER', practice: true },
      });
      expect(live.minigames.active?.practice).toEqual({ origin: 'STAR_SYSTEM_HUB' });
      const held = gameReducer(live, finish(live));
      expectHeld(held, live);
      expect(held.minigames.pendingResult?.practice).toEqual({ origin: 'STAR_SYSTEM_HUB' });
      const settled = gameReducer(held, ACK);
      expect(settled.gamePhase).toBe('STAR_SYSTEM_HUB');
      expect(settled.minigames.active).toBeNull();
      expect(settled.minigames.pendingResult).toBeNull();
      expect(settled.minigames.lastResult?.practice).toBe(true);
      expect(settled.minigames.lastResult?.won).toBe(held.minigames.pendingResult?.result.won);
      expect(economyOf(settled)).toEqual(economyOf(base));
    }
  );
});
