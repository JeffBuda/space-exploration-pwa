import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAME_CONSTANTS } from '@/engine/constants';
import { createAppTapRhythm } from '@/hooks/rhythmTimers';
import { TapRhythmContext } from './TapRhythmContext';
import { useTapCombo } from './useTapCombo';

const { CLICKER_DECAY_MS } = GAME_CONSTANTS;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

const tapAfter = (tap: () => void, pauseMs: number): void => {
  act(() => {
    vi.advanceTimersByTime(pauseMs);
    tap();
  });
};

describe('useTapCombo', () => {
  it('reports the skip seconds and tier of each tap in a quick streak', () => {
    const onTap = vi.fn<(skipSeconds: number, tier: number) => void>();
    const { result } = renderHook(() => useTapCombo(onTap));
    for (let i = 0; i < 4; i += 1) tapAfter(result.current.tap, 100);
    expect(onTap.mock.calls).toEqual([
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 3],
    ]);
    expect(result.current.tier).toBe(3);
    expect(result.current.secondsPerTap).toBe(2);
  });

  it('starts over after a pause longer than the decay window', () => {
    const onTap = vi.fn<(skipSeconds: number, tier: number) => void>();
    const { result } = renderHook(() => useTapCombo(onTap));
    tapAfter(result.current.tap, 100);
    tapAfter(result.current.tap, 100);
    tapAfter(result.current.tap, CLICKER_DECAY_MS + 1);
    expect(onTap).toHaveBeenLastCalledWith(1, 0);
  });

  it('drops the shown tier to 0 when the streak times out', () => {
    const { result } = renderHook(() => useTapCombo());
    tapAfter(result.current.tap, 100);
    tapAfter(result.current.tap, 100);
    expect(result.current.tier).toBe(1);
    act(() => {
      vi.advanceTimersByTime(CLICKER_DECAY_MS);
    });
    expect(result.current.tier).toBe(0);
    expect(result.current.secondsPerTap).toBe(1);
  });

  it('records each tap on the shared rhythm so other screens can see it', () => {
    const rhythm = createAppTapRhythm(CLICKER_DECAY_MS);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <TapRhythmContext.Provider value={rhythm}>{children}</TapRhythmContext.Provider>
    );
    const { result } = renderHook(() => useTapCombo(), { wrapper });
    tapAfter(result.current.tap, 100);
    expect(rhythm.lastClickerTapMs()).toBe(Date.now());
  });

  it('clears its timer on unmount', () => {
    const { result, unmount } = renderHook(() => useTapCombo());
    tapAfter(result.current.tap, 100);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
