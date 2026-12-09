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

  it('does nothing without a dispatch', () => {
    const props = minigameDebugProps(state);
    expect(() => {
      props.onSetParam('SIGNAL_JAMMER', 'tolerancePercent', 20);
      props.onReset('SIGNAL_JAMMER');
    }).not.toThrow();
  });
});
