import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useAnimationClock } from './useAnimationClock';

function stubMotionPreference(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe('useAnimationClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('advances with animation frames', () => {
    stubMotionPreference(false);
    const { result } = renderHook(() => useAnimationClock());
    expect(result.current).toBe(0);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBeGreaterThan(0);
  });

  it('holds still when the user prefers reduced motion', () => {
    stubMotionPreference(true);
    const { result } = renderHook(() => useAnimationClock());
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBe(0);
  });

  it('stops its frame loop on unmount', () => {
    stubMotionPreference(false);
    const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame');
    const { unmount } = renderHook(() => useAnimationClock());
    unmount();
    expect(cancel).toHaveBeenCalled();
  });
});
