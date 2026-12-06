import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useMediaQuery } from './useMediaQuery';

type Listener = () => void;

function stubMatchMedia(initial: boolean) {
  const listeners = new Set<Listener>();
  const list = { matches: initial } as { matches: boolean } & Partial<MediaQueryList>;
  list.addEventListener = ((_: string, cb: Listener) => listeners.add(cb)) as never;
  list.removeEventListener = ((_: string, cb: Listener) => listeners.delete(cb)) as never;
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => list)
  );
  return {
    set(next: boolean) {
      list.matches = next;
      listeners.forEach((cb) => cb());
    },
    listenerCount: () => listeners.size,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('useMediaQuery', () => {
  it('reports the current match and follows changes', () => {
    const mq = stubMatchMedia(false);
    const { result, unmount } = renderHook(() => useMediaQuery('(min-width: 1280px)'));
    expect(result.current).toBe(false);
    act(() => mq.set(true));
    expect(result.current).toBe(true);
    unmount();
    expect(mq.listenerCount()).toBe(0);
  });

  it('is false when matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result } = renderHook(() => useMediaQuery('(min-width: 1280px)'));
    expect(result.current).toBe(false);
  });
});
