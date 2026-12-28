import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

  describe('without a replacement, resets the copy of the running bundle', () => {
    const SCOPE = 'http://localhost:3000/';

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    function stubBrowser({ reachable = true }: { reachable?: boolean } = {}) {
      const unregister = vi.fn().mockResolvedValue(true);
      const deleteCache = vi.fn().mockResolvedValue(true);
      const reload = vi.fn();
      const fetchMock = vi.fn().mockResolvedValue({ ok: reachable });
      vi.stubGlobal('fetch', fetchMock);
      vi.stubGlobal('navigator', {
        serviceWorker: { getRegistration: () => Promise.resolve({ scope: SCOPE, unregister }) },
      });
      vi.stubGlobal('caches', {
        keys: () => Promise.resolve([`workbox-precache-v2-${SCOPE}`, 'voice-runtime']),
        delete: deleteCache,
      });
      vi.stubGlobal('location', { reload });
      return { unregister, deleteCache, reload, fetchMock };
    }

    it('drops the worker and its precache, then reloads, after asking the server', async () => {
      const { unregister, deleteCache, reload, fetchMock } = stubBrowser();
      const { result } = renderHook(() => useForceUpdate());
      act(() => {
        result.current.start();
      });
      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
      expect(fetchMock).toHaveBeenCalledWith('/sw.js', { cache: 'no-store' });
      expect(unregister).toHaveBeenCalledTimes(1);
      expect(deleteCache).toHaveBeenCalledTimes(1);
      expect(deleteCache).toHaveBeenCalledWith(`workbox-precache-v2-${SCOPE}`);
      expect(result.current.state).toBe('working');
    });

    it('changes nothing when the server does not answer', async () => {
      const { unregister, reload } = stubBrowser({ reachable: false });
      const { result } = renderHook(() => useForceUpdate());
      act(() => {
        result.current.start();
      });
      await waitFor(() => expect(result.current.state).toBe('offline'));
      expect(unregister).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
    });

    it('fails inside the reset, not at the tap, when the browser has no cache storage', async () => {
      const { reload } = stubBrowser();
      vi.stubGlobal('caches', undefined);
      const { result } = renderHook(() => useForceUpdate());
      act(() => {
        result.current.start();
      });
      await waitFor(() => expect(result.current.state).toBe('failed'));
      expect(reload).not.toHaveBeenCalled();
    });
  });
});
