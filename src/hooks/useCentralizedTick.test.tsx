import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialGameState, type GameAction, type GameState } from '@/engine/gameStateMachine';
import { OFFLINE_WELCOME_BACK_THRESHOLD_MS } from '@/engine/offlineProgression';
import { resumeBaselineMs, useCentralizedTick } from './useCentralizedTick';

const hub: GameState = { ...createInitialGameState('tick-hook'), gamePhase: 'STAR_SYSTEM_HUB' };
const ambush: GameState = { ...hub, gamePhase: 'PIRATE_ENCOUNTER' };
const transit: GameState = { ...hub, gamePhase: 'IN_TRANSIT' };

function setVisibility(value: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { value, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

const tickDeltas = (dispatch: ReturnType<typeof vi.fn>): number[] =>
  dispatch.mock.calls.map(
    ([action]) => (action as Extract<GameAction, { type: 'TICK' }>).payload.deltaMs
  );

function setup(state: GameState = hub, speedMultiplier = 1) {
  const dispatch = vi.fn<(action: GameAction) => void>();
  const view = renderHook(
    (props: { state: GameState }) =>
      useCentralizedTick({ state: props.state, dispatch, speedMultiplier }),
    { initialProps: { state } }
  );
  return { dispatch, ...view };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  setVisibility('visible');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useCentralizedTick', () => {
  it('ticks once per second on an idle screen with the measured delta', () => {
    const { dispatch } = setup();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(tickDeltas(dispatch)).toEqual([1000, 1000, 1000]);
  });

  it('ticks once per second in a pirate ambush: the minigame runs in the UI, not on ticks', () => {
    const { dispatch } = setup(ambush);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('scales the delta by the speed multiplier', () => {
    const { dispatch } = setup(hub, 4);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(tickDeltas(dispatch)).toEqual([4000]);
  });

  it('keeps the elapsed time when the state changes the interval', () => {
    const { dispatch, rerender } = setup();
    act(() => {
      vi.advanceTimersByTime(600);
    });
    rerender({ state: transit });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(tickDeltas(dispatch)).toEqual([850]);
  });

  it('does not tick while the page is hidden', () => {
    const { dispatch } = setup();
    act(() => setVisibility('hidden'));
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('applies a short hidden gap as one tick when the page returns', () => {
    const { dispatch } = setup();
    act(() => setVisibility('hidden'));
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    act(() => {
      setVisibility('visible');
      vi.advanceTimersByTime(0);
    });
    expect(tickDeltas(dispatch)).toEqual([30_000]);
  });

  it('leaves a long hidden gap to offline progression', () => {
    const { dispatch } = setup();
    act(() => setVisibility('hidden'));
    act(() => {
      vi.advanceTimersByTime(OFFLINE_WELCOME_BACK_THRESHOLD_MS + 5000);
    });
    act(() => {
      setVisibility('visible');
      vi.advanceTimersByTime(0);
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('stops ticking after unmount', () => {
    const { dispatch, unmount } = setup();
    unmount();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('starts hidden without ticking, then ticks once visible', () => {
    setVisibility('hidden');
    const { dispatch } = setup();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(dispatch).not.toHaveBeenCalled();
    act(() => {
      setVisibility('visible');
      vi.advanceTimersByTime(0);
    });
    expect(tickDeltas(dispatch)).toEqual([5000]);
  });
});

describe('resumeBaselineMs', () => {
  it('keeps the last tick time for a gap inside the threshold', () => {
    expect(resumeBaselineMs(1000, 1000 + OFFLINE_WELCOME_BACK_THRESHOLD_MS)).toBe(1000);
  });

  it('moves to now for a gap beyond the threshold', () => {
    const now = 1000 + OFFLINE_WELCOME_BACK_THRESHOLD_MS + 1;
    expect(resumeBaselineMs(1000, now)).toBe(now);
  });
});
