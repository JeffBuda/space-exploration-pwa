import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createPwaUpdateStore, pwaUpdateStore } from '@/lib/pwaUpdateStore';
import { usePwaUpdate } from './usePwaUpdate';

describe('usePwaUpdate', () => {
  it('re-renders when a service worker update becomes ready', () => {
    const store = createPwaUpdateStore();
    const { result } = renderHook(() => usePwaUpdate(store));
    expect(result.current.updateReady).toBe(false);
    act(() => store.markUpdateReady(vi.fn()));
    expect(result.current.updateReady).toBe(true);
  });

  it('exposes apply and dismiss bound to the store', () => {
    const store = createPwaUpdateStore();
    const apply = vi.fn();
    const { result } = renderHook(() => usePwaUpdate(store));
    act(() => store.markUpdateReady(apply));
    act(() => result.current.applyUpdate());
    expect(apply).toHaveBeenCalledTimes(1);
    act(() => result.current.dismiss());
    expect(result.current.updateReady).toBe(false);
  });

  it('defaults to the app-wide store', () => {
    const { result } = renderHook(() => usePwaUpdate());
    expect(result.current.updateReady).toBe(pwaUpdateStore.getSnapshot().updateReady);
  });

  it('exposes the manual check: not possible until registered, then a bound look', async () => {
    const store = createPwaUpdateStore();
    const { result } = renderHook(() => usePwaUpdate(store));
    expect(result.current.canCheck).toBe(false);
    expect(result.current.checkState).toBe('idle');
    act(() => store.attachChecker(() => Promise.resolve('offline')));
    expect(result.current.canCheck).toBe(true);
    await act(async () => {
      result.current.checkForUpdate();
      await Promise.resolve();
    });
    expect(result.current.checkState).toBe('offline');
  });

  it('exposes the time of the last answered check', () => {
    const store = createPwaUpdateStore();
    const { result } = renderHook(() => usePwaUpdate(store));
    expect(result.current.lastCheckedAt).toBeNull();
    act(() => store.recordCheck(1_234));
    expect(result.current.lastCheckedAt).toBe(1_234);
  });
});
