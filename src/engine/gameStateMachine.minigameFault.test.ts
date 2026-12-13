import { describe, expect, it } from 'vitest';
import { registryOf } from './engineEnv';
import { createGameReducer, createInitialGameState } from './gameStateMachine';
import type { GameState } from './gameStateMachine.types';
import type { MinigameBinding } from './minigames/bind';
import { MINIGAME_DEFS } from '@/minigames';
import { gameReducer } from '@/game/gameReducer';

const hop = { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 60, energyCost: 5 };

function ambushed(): GameState {
  const base = createInitialGameState('fault-seed');
  return gameReducer(
    { ...base, gamePhase: 'IN_TRANSIT', activeHop: hop },
    {
      type: 'TRIGGER_PIRATE_AMBUSH',
    }
  );
}

function reducerWith(patch: Partial<MinigameBinding>) {
  const jammer = { ...MINIGAME_DEFS.SIGNAL_JAMMER, ...patch };
  return createGameReducer({ minigames: registryOf({ ...MINIGAME_DEFS, SIGNAL_JAMMER: jammer }) });
}

const explode = (): never => {
  throw new Error('a game bug');
};

describe('a game whose own code throws inside the reducer', () => {
  it('settles the run by the d100 roll when the judge throws, and marks it FAULT', () => {
    const live = ambushed();
    const log = { steps: 0, events: [] };
    const fragile = reducerWith({ judge: explode });
    const held = fragile(live, { type: 'MINIGAME_SUBMIT', payload: { log } });
    expect(held.gamePhase).toBe('MINIGAME');
    expect(held.minigames.pendingResult?.result.finalMode).toBe('FAULT');
    expect(held.minigames.lastResult ?? null).toBeNull();
    const faulted = fragile(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    const assisted = gameReducer(gameReducer(live, { type: 'MINIGAME_ASSIST' }), {
      type: 'MINIGAME_ACKNOWLEDGE_RESULT',
    });
    expect(faulted.minigames.active).toBeNull();
    expect(faulted.minigames.lastResult).toEqual({
      ...assisted.minigames.lastResult,
      finalMode: 'FAULT',
    });
    expect({ ...faulted, minigames: assisted.minigames }).toEqual(assisted);
    expect(faulted.minigames.lastAssist).toEqual(assisted.minigames.lastAssist);
  });

  it('still starts a run on the lane when the entry facts cannot be read', () => {
    const base = createInitialGameState('fault-seed');
    const state = { ...base, gamePhase: 'IN_TRANSIT' as const, activeHop: hop };
    const started = reducerWith({ entry: explode })(state, { type: 'TRIGGER_PIRATE_AMBUSH' });
    expect(started.minigames.active?.context).toBe('a>b');
    expect(started.gamePhase).toBe('MINIGAME');
  });

  it('judges a healthy game exactly as before', () => {
    const live = ambushed();
    const key = live.minigames.active?.key ?? '';
    const log = MINIGAME_DEFS.SIGNAL_JAMMER.solve(key, live.minigames.active ?? undefined);
    const settled = gameReducer(gameReducer(live, { type: 'MINIGAME_SUBMIT', payload: { log } }), {
      type: 'MINIGAME_ACKNOWLEDGE_RESULT',
    });
    expect(settled.minigames.lastResult).toMatchObject({ won: true, finalMode: 'JAMMED' });
  });
});
