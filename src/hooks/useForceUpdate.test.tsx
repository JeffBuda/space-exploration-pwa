import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useForceUpdate } from './useForceUpdate';

describe('useForceUpdate', () => {
  it('starts idle and shows working until the page restarts', async () => {
    const reset = vi.fn().mockResolvedValue('reloading');
    const { result } = renderHook(() => useForceUpdate(reset));
    expect(result.current.state).toBe('idle');
    await act(async () => {
      result.current.start();
      await Promise.resolve();
    });
    expect(reset).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('working');
  });

  it.each(['offline', 'failed'] as const)('reports a reset that ended %s', async (outcome) => {
    const reset = vi.fn().mockResolvedValue(outcome);
    const { result } = renderHook(() => useForceUpdate(reset));
    await act(async () => {
      result.current.start();
      await Promise.resolve();
    });
    expect(result.current.state).toBe(outcome);
  });

  it('defaults to the reset of the running bundle, which has nothing to reset without a page', async () => {
    const { result } = renderHook(() => useForceUpdate());
    await act(async () => {
      result.current.start();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(['working', 'offline', 'failed']).toContain(result.current.state);
  });
});
