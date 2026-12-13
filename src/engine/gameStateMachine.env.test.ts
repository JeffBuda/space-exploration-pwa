import { describe, expect, it } from 'vitest';
import { registryOf } from './engineEnv';
import { createGameReducer, createInitialGameState } from './gameStateMachine';
import { beginMinigame } from './gameStateMachine.minigames';
import type { GameState } from './gameStateMachine.types';
import type { MinigameBinding } from './minigames/bind';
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
    expect(only(live, action).minigames.active).not.toBeNull();
    const settled = only(only(live, action), { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(settled.minigames.active).toBeNull();
  });

  it('takes the Lander context from its binding, not from the reducer', () => {
    const base = createInitialGameState('env-seed');
    const body = (base.universeBodies.sol ?? [])[0];
    const state: GameState = {
      ...base,
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: body?.id ?? null,
      scannedBodyIds: body ? [body.id] : [],
    };
    const entered = createGameReducer({
      minigames: registryOf({ MINING_PROBE_LANDER: LANDER_BINDING }),
    })(state, { type: 'APPROACH_LANDING' });
    expect(entered.gamePhase).toBe('MINIGAME');
    expect(entered.minigames.active?.context).toBe(LANDER_BINDING.entry?.(state).context);
    expect(entered.minigames.active?.course).toEqual(LANDER_BINDING.entry?.(state).course);
    expect(NONE(state, { type: 'APPROACH_LANDING' })).toBe(state);
  });
});

describe('a game needs no phase of its own', () => {
  /** A new game standing in the Lander's slot: its own rules, the shared MINIGAME phase, no phase edit. */
  const FAKE: MinigameBinding = {
    ...LANDER_BINDING,
    triggers: ['BODY_LANDING'],
    traits: { cadence: 'IDLE', onBody: true, routeLocked: false, inTransitFamily: false },
    onWin: (state) => ({ ...state, gamePhase: 'LANDED_MINING', credits: state.credits + 7 }),
    onLose: (state) => ({ ...state, gamePhase: 'ORBITING_BODY' }),
  };
  const reduce = createGameReducer({ minigames: registryOf({ MINING_PROBE_LANDER: FAKE }) });
  const fakeBase = createInitialGameState('fake-seed');
  const fakeBody = (fakeBase.universeBodies.sol ?? [])[0];
  const landing: GameState = {
    ...fakeBase,
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: fakeBody?.id ?? null,
    scannedBodyIds: fakeBody ? [fakeBody.id] : [],
  };

  it('enters on the shared phase with the traits of its def', () => {
    const entered = reduce(landing, { type: 'APPROACH_LANDING' });
    expect(entered.gamePhase).toBe('MINIGAME');
    expect(entered.minigames.active?.traits).toEqual(FAKE.traits);
  });

  it('settles a win even when reading its final state throws, with no final state passed', () => {
    let seenFinalState: unknown = 'unset';
    const fragile: MinigameBinding = {
      ...FAKE,
      finalStateFor: () => {
        throw new Error('boom');
      },
      onWin: (state, outcome) => {
        seenFinalState = outcome?.finalState;
        return { ...state, gamePhase: 'LANDED_MINING', credits: state.credits + 7 };
      },
    };
    const reduceFragile = createGameReducer({
      minigames: registryOf({ MINING_PROBE_LANDER: fragile }),
    });
    const entered = reduceFragile(landing, { type: 'APPROACH_LANDING' });
    const log = LANDER_BINDING.solve(entered.minigames.active?.key ?? '');
    const held = reduceFragile(entered, { type: 'MINIGAME_SUBMIT', payload: { log } });
    expect(held.credits).toBe(landing.credits);
    const won = reduceFragile(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(won.gamePhase).toBe('LANDED_MINING');
    expect(won.credits).toBe(landing.credits + 7);
    expect(seenFinalState).toBeUndefined();
  });

  it('is settled by the reducer, which runs the def and not a phase table', () => {
    const entered = reduce(landing, { type: 'APPROACH_LANDING' });
    const lost = reduce(reduce(entered, { type: 'MINIGAME_ABORT' }), {
      type: 'MINIGAME_ACKNOWLEDGE_RESULT',
    });
    expect(lost.gamePhase).toBe('ORBITING_BODY');
    const won = reduce(reduce(entered, { type: 'MINIGAME_ASSIST' }), {
      type: 'MINIGAME_ACKNOWLEDGE_RESULT',
    });
    expect(['LANDED_MINING', 'ORBITING_BODY']).toContain(won.gamePhase);
  });
});
