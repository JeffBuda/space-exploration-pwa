import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import type { GameAction, GameState } from './gameStateMachine.types';
import { bankruptcyOutcome } from './financials';
import { gameReducer } from '@/game/gameReducer';

const BASE = createInitialGameState('debug-command-flag-seed');

const DEBUG_ACTIONS: readonly GameAction[] = [
  { type: 'DEBUG_SET_CREDITS', payload: { credits: 500 } },
  { type: 'DEBUG_SET_ENERGY', payload: { energy: 10 } },
  { type: 'DEBUG_MOVE_PLAYER', payload: { placeId: 'sol' } },
  { type: 'DEBUG_SET_BANKRUPTCY_LIMIT', payload: { limitCredits: 0 } },
  {
    type: 'DEBUG_SET_MINIGAME_PARAM',
    payload: { kind: 'SIGNAL_JAMMER', paramId: 'tolerancePercent', value: 40 },
  },
  { type: 'DEBUG_RESET_MINIGAME_PARAMS', payload: {} },
  { type: 'DEBUG_START_MINIGAME', payload: { kind: 'SIGNAL_JAMMER' } },
];

const tunedOnce = (state: GameState): GameState =>
  gameReducer(state, {
    type: 'DEBUG_SET_MINIGAME_PARAM',
    payload: { kind: 'SIGNAL_JAMMER', paramId: 'tolerancePercent', value: 40 },
  });

describe('debug command flag', () => {
  it('starts clear', () => {
    expect(BASE.debug.commandUsed).toBe(false);
  });

  it.each(DEBUG_ACTIONS.map((action) => [action.type, action] as const))(
    '%s marks the run',
    (_type, action) => {
      expect(gameReducer(BASE, action).debug.commandUsed).toBe(true);
    }
  );

  it('marks the run even when the reducer rejects the payload', () => {
    const rejected = gameReducer(BASE, {
      type: 'DEBUG_SET_MINIGAME_PARAM',
      payload: { kind: 'NO_SUCH_GAME' as 'SIGNAL_JAMMER', paramId: 'x', value: 1 },
    });
    expect(rejected.debug.commandUsed).toBe(true);
    expect(rejected.debug.minigameTuning).toEqual({});
    expect(rejected.debug.tuned).toBe(false);
  });

  it('is not set by ordinary actions or by the debug console toggle', () => {
    expect(gameReducer(BASE, { type: 'TOGGLE_SYSTEM_MENU' }).debug.commandUsed).toBe(false);
    const consoleOpened = gameReducer(BASE, { type: 'TOGGLE_DEBUG_CONSOLE' });
    expect(consoleOpened.debugConsoleOpen).toBe(true);
    expect(consoleOpened.debug.commandUsed).toBe(false);
  });

  it('stays set through later actions and through clearing the tuning', () => {
    const used = gameReducer(BASE, { type: 'DEBUG_SET_CREDITS', payload: { credits: 500 } });
    const afterTick = gameReducer(used, { type: 'TOGGLE_SYSTEM_MENU' });
    expect(afterTick.debug.commandUsed).toBe(true);
    const cleared = gameReducer(tunedOnce(used), {
      type: 'DEBUG_RESET_MINIGAME_PARAMS',
      payload: {},
    });
    expect(cleared.debug).toEqual({ minigameTuning: {}, tuned: false, commandUsed: true });
  });

  it('is cleared by a new run', () => {
    const used = gameReducer(BASE, { type: 'DEBUG_SET_CREDITS', payload: { credits: 500 } });
    expect(gameReducer(used, { type: 'RESET_NEW_RUN' }).debug.commandUsed).toBe(false);
  });

  it('is still recorded after bankruptcy, which blocks the action itself', () => {
    const bankrupt: GameState = {
      ...BASE,
      gamePhase: 'END_GAME',
      endGameOutcome: bankruptcyOutcome(),
    };
    const blocked = gameReducer(bankrupt, {
      type: 'DEBUG_START_MINIGAME',
      payload: { kind: 'SIGNAL_JAMMER' },
    });
    expect(blocked.gamePhase).toBe('END_GAME');
    expect(blocked.debug.commandUsed).toBe(true);
  });
});
