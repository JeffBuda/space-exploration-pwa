/** G-14: the engine plays on, and never crashes or wipes a save, when no minigame is registered. */
import { describe, expect, it } from 'vitest';
import { registryOf } from './engineEnv';
import { createGameReducer, createInitialGameState } from './gameStateMachine';
import type { GameState } from './gameStateMachine.types';
import { getDirectNeighborIds } from './starMapDiscovery';
import { withPirateDefaults } from '@/lib/saveMigrations';

const reduce = createGameReducer({ minigames: registryOf({}) });
const NO_KINDS: ReadonlySet<string> = new Set();

function inTransit(): GameState {
  const hub = reduce(createInitialGameState('no-games'), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
  const next = getDirectNeighborIds(hub.currentLocationId, hub.universeEdges)[0];
  return {
    ...hub,
    gamePhase: 'IN_TRANSIT',
    activeRoute: [next],
    activeHop: {
      fromNodeId: hub.currentLocationId,
      toNodeId: next,
      remainingSeconds: 60,
      energyCost: 5,
    },
  };
}

describe('engine without games', () => {
  it('completes a hop by time-skips without ever entering a minigame', () => {
    let state = inTransit();
    for (let i = 0; i < 200 && state.gamePhase === 'IN_TRANSIT'; i += 1) {
      state = reduce(state, { type: 'TRIGGER_PIRATE_AMBUSH' });
      state = reduce(state, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 3 } });
      expect(state.minigames.active).toBeNull();
    }
    expect(state.gamePhase).not.toBe('IN_TRANSIT');
    expect(state.gamePhase).not.toBe('PIRATE_ENCOUNTER');
  });

  it('ignores a submit for a run no registered game can judge', () => {
    const state = inTransit();
    const log = { events: [], steps: 0 } as never;
    expect(reduce(state, { type: 'MINIGAME_SUBMIT', payload: { log } })).toBe(state);
    expect(reduce(state, { type: 'MINIGAME_ASSIST' })).toBe(state);
  });

  it('loads a save whose active game is unknown by returning the player to the phase before it', () => {
    const saved = {
      ...inTransit(),
      gamePhase: 'PIRATE_ENCOUNTER',
      minigames: { attempts: {}, active: { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1 } },
    };
    const loaded = withPirateDefaults(saved, NO_KINDS) as GameState;
    expect(loaded.gamePhase).toBe('IN_TRANSIT');
    expect(loaded.minigames.active).toBeNull();
    expect(loaded.credits).toBe(saved.credits);
  });
});
