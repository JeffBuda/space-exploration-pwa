import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useWallClockMs } from './useWallClockMs';

afterEach(() => {
  vi.useRealTimers();
});

describe('useWallClockMs', () => {
  it('starts at the current time and refreshes on the interval', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0, 0));
    const { result } = renderHook(() => useWallClockMs(1000));
    const start = result.current;
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current).toBe(start + 3000);
  });

  it('stops its timer on unmount', () => {
    vi.useFakeTimers();
    const { unmount } = renderHook(() => useWallClockMs(1000));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
