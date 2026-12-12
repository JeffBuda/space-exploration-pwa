import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { minigameDebugProps } from './minigameDebug';

const state = createInitialGameState('debug-seed');

describe('minigameDebugProps', () => {
  it('builds the games from the live tuning', () => {
    const tuned = gameReducer(state, {
      type: 'DEBUG_SET_MINIGAME_PARAM',
      payload: { kind: 'MINING_PROBE_LANDER', paramId: 'gravityPercent', value: 150 },
    });
    const lander = minigameDebugProps(tuned).games.find(
      (game) => game.kind === 'MINING_PROBE_LANDER'
    );
    expect(lander?.tuned).toBe(true);
  });

  it('dispatches the set and reset actions, and a round trip through the reducer clears the tuning', () => {
    const dispatch = vi.fn();
    const props = minigameDebugProps(state, dispatch);
    props.onSetParam('MINING_PROBE_LANDER', 'gravityPercent', 150);
    props.onReset('MINING_PROBE_LANDER');
    props.onReset('SIGNAL_JAMMER', 'tolerancePercent');
    expect(dispatch.mock.calls).toEqual([
      [
        {
          type: 'DEBUG_SET_MINIGAME_PARAM',
          payload: { kind: 'MINING_PROBE_LANDER', paramId: 'gravityPercent', value: 150 },
        },
      ],
      [
        {
          type: 'DEBUG_RESET_MINIGAME_PARAMS',
          payload: { kind: 'MINING_PROBE_LANDER', paramId: undefined },
        },
      ],
      [
        {
          type: 'DEBUG_RESET_MINIGAME_PARAMS',
          payload: { kind: 'SIGNAL_JAMMER', paramId: 'tolerancePercent' },
        },
      ],
    ]);
  });

  it('starts a practice run of the game through the reducer', () => {
    const dispatch = vi.fn();
    minigameDebugProps(state, dispatch).onStart('SOLDIERING_CIRCUIT');
    const action = {
      type: 'DEBUG_START_MINIGAME' as const,
      payload: { kind: 'SOLDIERING_CIRCUIT' as const, practice: true },
    };
    expect(dispatch).toHaveBeenCalledWith(action);
    const started = gameReducer(state, action);
    expect(started.gamePhase).toBe('MINIGAME');
    expect(started.minigames.active?.kind).toBe('SOLDIERING_CIRCUIT');
  });

  it('does nothing without a dispatch', () => {
    const props = minigameDebugProps(state);
    expect(() => {
      props.onSetParam('SIGNAL_JAMMER', 'tolerancePercent', 20);
      props.onReset('SIGNAL_JAMMER');
      props.onStart('SIGNAL_JAMMER');
    }).not.toThrow();
  });
});
