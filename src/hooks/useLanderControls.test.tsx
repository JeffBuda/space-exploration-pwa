import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLanderControls } from './useLanderControls';

const key = (type: 'keydown' | 'keyup', code: string): void => {
  act(() => {
    window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
  });
};

describe('useLanderControls', () => {
  it('logs one input per change, merging keyboard and pointer holds', () => {
    const input = vi.fn();
    const { result } = renderHook(() => useLanderControls(input, true));
    key('keydown', 'ArrowUp');
    key('keydown', 'Space');
    expect(input).toHaveBeenCalledTimes(1);
    expect(input).toHaveBeenLastCalledWith([0, 0, 1]);
    act(() => {
      result.current.hold('left', true);
    });
    expect(input).toHaveBeenLastCalledWith([1, 0, 1]);
    expect(result.current.thrust).toEqual({ left: 1, right: 0, up: 1 });
    key('keyup', 'ArrowUp');
    expect(input).toHaveBeenCalledTimes(3);
    expect(input).toHaveBeenLastCalledWith([1, 0, 0]);
  });

  it('ignores unrelated keys and releases everything when disabled', () => {
    const input = vi.fn();
    const { rerender } = renderHook(({ on }) => useLanderControls(input, on), {
      initialProps: { on: true },
    });
    key('keydown', 'KeyQ');
    expect(input).not.toHaveBeenCalled();
    key('keydown', 'KeyD');
    expect(input).toHaveBeenLastCalledWith([0, 1, 0]);
    rerender({ on: false });
    expect(input).toHaveBeenLastCalledWith([0, 0, 0]);
    key('keydown', 'KeyA');
    expect(input).toHaveBeenCalledTimes(2);
  });
});
