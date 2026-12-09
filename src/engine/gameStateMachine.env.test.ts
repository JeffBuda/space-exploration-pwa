import { describe, expect, it } from 'vitest';
import { registryOf } from './engineEnv';
import { createGameReducer, createInitialGameState } from './gameStateMachine';
import { beginMinigame } from './gameStateMachine.minigames';
import type { GameState } from './gameStateMachine.types';
import { LANDER_BINDING } from '@/minigames/mining-probe-lander/def';
import { MINIGAME_DEFS } from '@/minigames';
import { SIGNAL_JAMMER_BINDING } from '@/minigames/signal-jammer/def';
import { gameReducer } from '@/game/gameReducer';

const NONE = createGameReducer({ minigames: registryOf({}) });
const FULL_ENV = { minigames: registryOf(MINIGAME_DEFS) };

function ambushed(): GameState {
  const base = createInitialGameState('env-seed');
  return beginMinigame(FULL_ENV, { ...base, gamePhase: 'IN_TRANSIT' }, 'SIGNAL_JAMMER');
}

describe('registryOf', () => {
  it('finds a registered kind and nothing else, even for inherited names', () => {
    const registry = registryOf({ SIGNAL_JAMMER: SIGNAL_JAMMER_BINDING });
    expect(registry.get('SIGNAL_JAMMER')).toBe(SIGNAL_JAMMER_BINDING);
    expect(registry.get('MINING_PROBE_LANDER')).toBeUndefined();
    expect(registry.get('constructor' as 'SIGNAL_JAMMER')).toBeUndefined();
  });
});

describe('the reducer is built from its registry', () => {
  it('does not enter a game its registry does not know', () => {
    const state = createInitialGameState('env-seed');
    expect(beginMinigame({ minigames: registryOf({}) }, state, 'SIGNAL_JAMMER')).toBe(state);
  });

  it('treats a submit, an assist and an abort for an unknown kind as no-ops', () => {
    const live = ambushed();
    const log = SIGNAL_JAMMER_BINDING.solve(live.minigames.active?.key ?? '');
    expect(NONE(live, { type: 'MINIGAME_SUBMIT', payload: { log } })).toBe(live);
    expect(NONE(live, { type: 'MINIGAME_ASSIST' })).toBe(live);
    expect(NONE(live, { type: 'PIRATE_BREACH' })).toBe(live);
  });

  it('judges with the registry it was given, like the default reducer does', () => {
    const live = ambushed();
    const log = SIGNAL_JAMMER_BINDING.solve(live.minigames.active?.key ?? '');
    const only = createGameReducer({
      minigames: registryOf({ SIGNAL_JAMMER: SIGNAL_JAMMER_BINDING }),
    });
    const action = { type: 'MINIGAME_SUBMIT', payload: { log } } as const;
    expect(only(live, action)).toEqual(gameReducer(live, action));
    expect(only(live, action).minigames.active).toBeNull();
  });

  it('takes the Lander context from its binding, not from the reducer', () => {
    const base = createInitialGameState('env-seed');
    const state = {
      ...base,
      gamePhase: 'LANDING_APPROACH',
      descentRemainingSeconds: 1,
    } as GameState;
    const entered = createGameReducer({
      minigames: registryOf({ MINING_PROBE_LANDER: LANDER_BINDING }),
    })(state, { type: 'ADVANCE_LANDING' });
    expect(entered.gamePhase).toBe('MINING_PROBE_LANDER');
    expect(entered.minigames.active?.context).toBe(LANDER_BINDING.entry?.(state).context);
    expect(entered.minigames.active?.course).toEqual(LANDER_BINDING.entry?.(state).course);
    expect(NONE(state, { type: 'ADVANCE_LANDING' }).gamePhase).toBe('LANDING_APPROACH');
  });
});
