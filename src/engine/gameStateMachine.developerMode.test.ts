/** S0a-3: the credit, energy and bankruptcy-limit overrides exist only where the composition root enables developer mode. */
import { describe, expect, it } from 'vitest';
import { registryOf } from './engineEnv';
import { createGameReducer, createInitialGameState } from './gameStateMachine';
import type { GameAction, GameState } from './gameStateMachine.types';

const PRODUCTION = createGameReducer({ minigames: registryOf({}), developerMode: false });
const DEVELOPER = createGameReducer({ minigames: registryOf({}), developerMode: true });
const DEFAULT_ENV = createGameReducer({ minigames: registryOf({}) });

const OVERRIDES: readonly GameAction[] = [
  { type: 'DEBUG_SET_CREDITS', payload: { credits: 12345 } },
  { type: 'DEBUG_SET_ENERGY', payload: { energy: 3 } },
  { type: 'DEBUG_SET_BANKRUPTCY_LIMIT', payload: { limitCredits: -7 } },
];

function fresh(): GameState {
  return createInitialGameState('developer-mode-seed');
}

describe('developer-only overrides without developer mode', () => {
  it.each(OVERRIDES)('$type leaves the state identical and returns the same object', (action) => {
    const state = fresh();
    expect(PRODUCTION(state, action)).toBe(state);
  });

  it('is the production behaviour when developerMode is not given at all', () => {
    const state = fresh();
    expect(DEFAULT_ENV(state, OVERRIDES[0])).toBe(state);
  });

  it('production keeps the energy the save holds', () => {
    const state = { ...fresh(), currentEnergy: 40 };
    expect(PRODUCTION(state, OVERRIDES[1]).currentEnergy).toBe(40);
  });
});

describe('developer-only overrides with developer mode', () => {
  it('DEBUG_SET_CREDITS sets the balance', () => {
    expect(DEVELOPER(fresh(), OVERRIDES[0]).credits).toBe(12345);
  });

  it('DEBUG_SET_ENERGY sets energy within the cap', () => {
    expect(DEVELOPER(fresh(), OVERRIDES[1]).currentEnergy).toBe(3);
  });

  it('DEBUG_SET_BANKRUPTCY_LIMIT stores the limit', () => {
    expect(DEVELOPER(fresh(), OVERRIDES[2]).bankruptcyCreditLimit).toBe(-7);
  });
});
