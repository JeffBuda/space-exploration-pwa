import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { createInitialGameState } from './gameStateMachine';
import type { GameAction, GameState } from './gameStateMachine.types';
import { INITIAL_TUTORIAL } from './tutorialState';

const fresh = (): GameState => createInitialGameState('tutorial-seed');

const mark = (state: GameState, screenId: string, understood = true): GameState =>
  gameReducer(state, { type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD', payload: { screenId, understood } });

const setEnabled = (state: GameState, enabled: boolean): GameState =>
  gameReducer(state, { type: 'SET_TUTORIAL_ENABLED', payload: { enabled } });

describe('tutorial mode state', () => {
  it('is on for a new game, with no screen understood', () => {
    expect(fresh().tutorial).toEqual({ enabled: true, dismissedScreenIds: [] });
  });

  it('turns on and off without forgetting which screens are understood', () => {
    const off = setEnabled(mark(fresh(), 'install-gate'), false);
    expect(off.tutorial).toEqual({ enabled: false, dismissedScreenIds: ['install-gate'] });
    expect(setEnabled(off, true).tutorial.enabled).toBe(true);
  });

  it('marks a screen understood once, and returns the same state when nothing changes', () => {
    const once = mark(fresh(), 'spaceport-welcome');
    expect(mark(once, 'spaceport-welcome')).toBe(once);
  });

  it('unmarks a screen, keeping the marks for the other screens', () => {
    const two = mark(mark(fresh(), 'a'), 'b');
    expect(mark(two, 'a', false).tutorial.dismissedScreenIds).toEqual(['b']);
  });

  it('leaves state alone when unmarking a screen that was never understood', () => {
    const state = fresh();
    expect(mark(state, 'a', false)).toBe(state);
  });

  it('RESET_TUTORIAL clears every mark and turns the tutorial back on', () => {
    const reset = gameReducer(setEnabled(mark(fresh(), 'install-gate'), false), {
      type: 'RESET_TUTORIAL',
    });
    expect(reset.tutorial).toEqual(INITIAL_TUTORIAL);
  });

  it('New Run starts the tutorial fresh: on, with nothing understood', () => {
    const disabled = setEnabled(mark(fresh(), 'install-gate'), false);
    expect(gameReducer(disabled, { type: 'RESET_NEW_RUN' }).tutorial).toEqual(INITIAL_TUTORIAL);
  });

  it('ignores a payload of the wrong type rather than storing it', () => {
    const state = fresh();
    const badEnabled = {
      type: 'SET_TUTORIAL_ENABLED',
      payload: { enabled: 'yes' },
    } as unknown as GameAction;
    const badScreen = {
      type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD',
      payload: { screenId: 4, understood: true },
    } as unknown as GameAction;
    expect(gameReducer(state, badEnabled)).toBe(state);
    expect(gameReducer(state, badScreen)).toBe(state);
  });

  it('stays changeable after bankruptcy, so the player can still reset the tutorial', () => {
    const bankrupt: GameState = {
      ...fresh(),
      gamePhase: 'END_GAME',
      endGameOutcome: {
        outcome: 'BANKRUPTCY',
        reason: 'BANKRUPTCY',
        headline: 'Bankrupt',
        narrative: '',
      },
    };
    expect(setEnabled(bankrupt, false).tutorial.enabled).toBe(false);
  });
});
