import { describe, expect, it } from 'vitest';
import { registryOf } from './engineEnv';
import { createGameReducer, createInitialGameState } from './gameStateMachine';
import type { GameAction } from './gameStateMachine.types';

const reducer = createGameReducer({ minigames: registryOf({}) });
const fresh = () => createInitialGameState('debug-overrides-seed');

describe('economy debug overrides', () => {
  it('DEBUG_SET_CREDITS sets the balance', () => {
    const action: GameAction = { type: 'DEBUG_SET_CREDITS', payload: { credits: 12345 } };
    expect(reducer(fresh(), action).credits).toBe(12345);
  });

  it('DEBUG_SET_ENERGY sets energy within the cap', () => {
    const action: GameAction = { type: 'DEBUG_SET_ENERGY', payload: { energy: 3 } };
    expect(reducer(fresh(), action).currentEnergy).toBe(3);
  });

  it('DEBUG_SET_BANKRUPTCY_LIMIT stores the limit', () => {
    const action: GameAction = {
      type: 'DEBUG_SET_BANKRUPTCY_LIMIT',
      payload: { limitCredits: -7 },
    };
    expect(reducer(fresh(), action).bankruptcyCreditLimit).toBe(-7);
  });

  it('each override also flags the run as using a debug command', () => {
    const action: GameAction = { type: 'DEBUG_SET_CREDITS', payload: { credits: 1 } };
    expect(reducer(fresh(), action).debug.commandUsed).toBe(true);
  });
});
