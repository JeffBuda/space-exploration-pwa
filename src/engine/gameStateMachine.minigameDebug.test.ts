import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import type { GameAction, GameState } from './gameStateMachine.types';
import { INITIAL_DEBUG } from './gameStateMachine.minigameDebug';
import { gameReducer } from '@/game/gameReducer';
import { MINIGAME_DEFS } from '@/minigames';
import { assertValidDebugState } from '@/test/debugInvariants';

const BASE = createInitialGameState('debug-tuning-seed');
const SOL_BODY = Object.values(BASE.universeBodies)[0]?.[0];

const inTransit: GameState = {
  ...BASE,
  gamePhase: 'IN_TRANSIT',
  activeHop: { fromNodeId: 'sol', toNodeId: 'alpha', remainingSeconds: 60, energyCost: 5 },
};
const orbiting: GameState = {
  ...BASE,
  gamePhase: 'ORBITING_BODY',
  selectedBodyId: SOL_BODY?.id ?? null,
};

/** A rejected `DEBUG_*` action changes nothing but the debug-command flag. */
const flagged = (state: GameState): GameState => ({
  ...state,
  debug: { ...state.debug, commandUsed: true },
});

const setParam = (
  state: GameState,
  kind: 'SIGNAL_JAMMER' | 'MINING_PROBE_LANDER',
  paramId: string,
  value: number
): GameState =>
  gameReducer(state, { type: 'DEBUG_SET_MINIGAME_PARAM', payload: { kind, paramId, value } });

const reset = (
  state: GameState,
  payload: Extract<GameAction, { type: 'DEBUG_RESET_MINIGAME_PARAMS' }>['payload']
) => gameReducer(state, { type: 'DEBUG_RESET_MINIGAME_PARAMS', payload });

describe('DEBUG_SET_MINIGAME_PARAM', () => {
  it('starts untuned', () => {
    expect(BASE.debug).toEqual(INITIAL_DEBUG);
  });

  it('stores a clamped whole override and flags the state as tuned', () => {
    const state = setParam(BASE, 'MINING_PROBE_LANDER', 'gravityPercent', 150.6);
    expect(state.debug.minigameTuning).toEqual({ MINING_PROBE_LANDER: { gravityPercent: 151 } });
    expect(state.debug.tuned).toBe(true);
    const high = setParam(BASE, 'MINING_PROBE_LANDER', 'gravityPercent', 9999);
    expect(high.debug.minigameTuning.MINING_PROBE_LANDER).toEqual({ gravityPercent: 300 });
    const low = setParam(BASE, 'MINING_PROBE_LANDER', 'gravityPercent', -5);
    expect(low.debug.minigameTuning.MINING_PROBE_LANDER).toEqual({ gravityPercent: 25 });
    assertValidDebugState(state.debug);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 'abc' as unknown as number])(
    'ignores the non-finite value %s',
    (value) => {
      expect(setParam(BASE, 'MINING_PROBE_LANDER', 'gravityPercent', value)).toEqual(flagged(BASE));
    }
  );

  it('ignores an unknown parameter and an unregistered game', () => {
    expect(setParam(BASE, 'SIGNAL_JAMMER', 'gravityPercent', 150)).toEqual(flagged(BASE));
    const orphan = gameReducer(BASE, {
      type: 'DEBUG_SET_MINIGAME_PARAM',
      payload: { kind: 'NO_SUCH_GAME' as 'SIGNAL_JAMMER', paramId: 'x', value: 1 },
    });
    expect(orphan).toEqual(flagged(BASE));
  });

  it('drops an override set back to the default, and the tuned flag with it', () => {
    const tuned = setParam(BASE, 'SIGNAL_JAMMER', 'tolerancePercent', 40);
    expect(tuned.debug.tuned).toBe(true);
    const back = setParam(tuned, 'SIGNAL_JAMMER', 'tolerancePercent', 10);
    expect(back.debug).toEqual({
      minigameTuning: { SIGNAL_JAMMER: {} },
      tuned: false,
      commandUsed: true,
    });
  });

  it('keeps the overrides of other parameters and games', () => {
    let state = setParam(BASE, 'MINING_PROBE_LANDER', 'gravityPercent', 150);
    state = setParam(state, 'MINING_PROBE_LANDER', 'safeSpeedPercent', 200);
    state = setParam(state, 'SIGNAL_JAMMER', 'tolerancePercent', 40);
    expect(state.debug.minigameTuning).toEqual({
      MINING_PROBE_LANDER: { gravityPercent: 150, safeSpeedPercent: 200 },
      SIGNAL_JAMMER: { tolerancePercent: 40 },
    });
  });
});

describe('DEBUG_RESET_MINIGAME_PARAMS', () => {
  const tuned = setParam(
    setParam(
      setParam(BASE, 'MINING_PROBE_LANDER', 'gravityPercent', 150),
      'MINING_PROBE_LANDER',
      'safeSpeedPercent',
      200
    ),
    'SIGNAL_JAMMER',
    'tolerancePercent',
    40
  );

  it('clears every override with no payload', () => {
    expect(reset(tuned, {}).debug).toEqual({ ...INITIAL_DEBUG, commandUsed: true });
  });

  it('clears one game, or one parameter of a game', () => {
    const oneGame = reset(tuned, { kind: 'MINING_PROBE_LANDER' });
    expect(oneGame.debug.minigameTuning).toEqual({ SIGNAL_JAMMER: { tolerancePercent: 40 } });
    const oneParam = reset(tuned, { kind: 'MINING_PROBE_LANDER', paramId: 'gravityPercent' });
    expect(oneParam.debug.minigameTuning.MINING_PROBE_LANDER).toEqual({ safeSpeedPercent: 200 });
    expect(oneParam.debug.tuned).toBe(true);
  });

  it('clears a parameter named without a game from every game', () => {
    expect(reset(tuned, { paramId: 'gravityPercent' }).debug.minigameTuning).toEqual({
      MINING_PROBE_LANDER: { safeSpeedPercent: 200 },
      SIGNAL_JAMMER: { tolerancePercent: 40 },
    });
  });
});

describe('DEBUG_START_MINIGAME (live)', () => {
  const start = (state: GameState, kind: 'SIGNAL_JAMMER' | 'MINING_PROBE_LANDER') =>
    gameReducer(state, { type: 'DEBUG_START_MINIGAME', payload: { kind, practice: false } });

  it('starts a jammer run only on a hop, and a lander run only at a selected body', () => {
    expect(start(BASE, 'SIGNAL_JAMMER')).toEqual(flagged(BASE));
    expect(start(BASE, 'MINING_PROBE_LANDER')).toEqual(flagged(BASE));
    expect(start(inTransit, 'MINING_PROBE_LANDER')).toEqual(flagged(inTransit));
    const jammer = start(inTransit, 'SIGNAL_JAMMER');
    expect(jammer.gamePhase).toBe('MINIGAME');
    expect(jammer.minigames.active?.kind).toBe('SIGNAL_JAMMER');
    const lander = start(orbiting, 'MINING_PROBE_LANDER');
    expect(lander.gamePhase).toBe('MINIGAME');
    expect(lander.minigames.active?.subject).toBe(SOL_BODY?.id);
  });

  it('does nothing while a run is already active', () => {
    const active = start(inTransit, 'SIGNAL_JAMMER');
    expect(start(active, 'SIGNAL_JAMMER')).toBe(active);
  });

  it('snapshots the overrides, so the oracle log wins the same run it was solved for', () => {
    const tuned = setParam(inTransit, 'SIGNAL_JAMMER', 'tolerancePercent', 40);
    const live = start(tuned, 'SIGNAL_JAMMER');
    const { active } = live.minigames;
    expect(active?.params).toEqual({
      tolerancePercent: 40,
      durationSeconds: 10,
      frequencyStepTenths: 1,
      amplitudeStepPercent: 2,
      frequencyTargetMaxTenths: 65,
      amplitudeTargetMaxPercent: 90,
      assistThresholdPercent: 50,
    });
    const later = setParam(live, 'SIGNAL_JAMMER', 'tolerancePercent', 1);
    expect(later.minigames.active?.params).toEqual({
      tolerancePercent: 40,
      durationSeconds: 10,
      frequencyStepTenths: 1,
      amplitudeStepPercent: 2,
      frequencyTargetMaxTenths: 65,
      amplitudeTargetMaxPercent: 90,
      assistThresholdPercent: 50,
    });
    if (!active) throw new Error('no active run');
    const log = MINIGAME_DEFS[active.kind].solve(active.key, active);
    const verdict = MINIGAME_DEFS[active.kind].judge(active.key, log, active);
    expect(verdict.won).toBe(true);
    const held = gameReducer(later, { type: 'MINIGAME_SUBMIT', payload: { log } });
    expect(held.minigames.lastResult ?? null).toBeNull();
    const done = gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(done.minigames.lastResult?.won).toBe(true);
  });

  it('snapshots the defaults when nothing is tuned', () => {
    const lander = start(orbiting, 'MINING_PROBE_LANDER');
    expect(lander.minigames.active?.params).toEqual(
      MINIGAME_DEFS.MINING_PROBE_LANDER.defaultParams
    );
  });

  it('a tuned lander run is solved and judged under its own snapshot', () => {
    const tuned = setParam(orbiting, 'MINING_PROBE_LANDER', 'gravityPercent', 25);
    const heavy = start(tuned, 'MINING_PROBE_LANDER').minigames.active;
    const normal = start(orbiting, 'MINING_PROBE_LANDER').minigames.active;
    if (!heavy || !normal) throw new Error('no active run');
    const def = MINIGAME_DEFS.MINING_PROBE_LANDER;
    const heavyLog = def.solve(heavy.key, heavy);
    expect(def.judge(heavy.key, heavyLog, heavy).won).toBe(true);
    expect(heavyLog).not.toEqual(def.solve(normal.key, normal));
  });
});

describe('RESET_NEW_RUN', () => {
  it('clears the tuning', () => {
    const tuned = setParam(BASE, 'SIGNAL_JAMMER', 'tolerancePercent', 40);
    expect(gameReducer(tuned, { type: 'RESET_NEW_RUN' }).debug).toEqual(INITIAL_DEBUG);
  });
});
