import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useDesktopPrefs } from './useDesktopPrefs';
import {
  DEFAULT_DESKTOP_PREFS,
  DESKTOP_PREFS_STORAGE_KEY,
  DRAWER_MAX_PX,
  SPLIT_MAX_PERCENT,
} from '@/lib/desktopPrefs';

function stubStorage(overrides: Partial<Storage> = {}): Map<string, string> {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    ...overrides,
  });
  return data;
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('useDesktopPrefs', () => {
  it('starts from defaults, persists changes and resets', () => {
    const data = stubStorage();
    const { result } = renderHook(() => useDesktopPrefs());
    expect(result.current.prefs).toEqual(DEFAULT_DESKTOP_PREFS);
    act(() => result.current.setSplitPercent(200));
    expect(result.current.prefs.splitPercent).toBe(SPLIT_MAX_PERCENT);
    act(() => result.current.setDensity('dense'));
    expect(JSON.parse(data.get(DESKTOP_PREFS_STORAGE_KEY) ?? '{}')).toEqual({
      splitPercent: SPLIT_MAX_PERCENT,
      density: 'dense',
      drawerHeightPx: DEFAULT_DESKTOP_PREFS.drawerHeightPx,
      starbotHeightPx: DEFAULT_DESKTOP_PREFS.starbotHeightPx,
    });
    expect(renderHook(() => useDesktopPrefs()).result.current.prefs.density).toBe('dense');
    act(() => result.current.reset());
    expect(result.current.prefs).toEqual(DEFAULT_DESKTOP_PREFS);
  });

  it('persists a clamped drawer height and can reset just that height', () => {
    const data = stubStorage();
    const { result } = renderHook(() => useDesktopPrefs());
    act(() => result.current.setDensity('dense'));
    act(() => result.current.setDrawerHeight(9999));
    expect(result.current.prefs.drawerHeightPx).toBe(DRAWER_MAX_PX);
    expect(
      (JSON.parse(data.get(DESKTOP_PREFS_STORAGE_KEY) ?? '{}') as { drawerHeightPx?: number })
        .drawerHeightPx
    ).toBe(DRAWER_MAX_PX);
    act(() => result.current.resetDrawerHeight());
    expect(result.current.prefs.drawerHeightPx).toBe(DEFAULT_DESKTOP_PREFS.drawerHeightPx);
    expect(result.current.prefs.density).toBe('dense');
  });

  it('persists a clamped StarBot height and can reset just that height', () => {
    stubStorage();
    const { result } = renderHook(() => useDesktopPrefs());
    act(() => result.current.setDensity('dense'));
    act(() => result.current.setStarbotHeight(9999));
    expect(result.current.prefs.starbotHeightPx).toBe(DRAWER_MAX_PX);
    act(() => result.current.resetStarbotHeight());
    expect(result.current.prefs.starbotHeightPx).toBe(DEFAULT_DESKTOP_PREFS.starbotHeightPx);
    expect(result.current.prefs.density).toBe('dense');
  });

  it('survives unavailable storage', () => {
    const boom = () => {
      throw new Error('blocked');
    };
    stubStorage({ getItem: boom, setItem: boom });
    const { result } = renderHook(() => useDesktopPrefs());
    act(() => result.current.setSplitPercent(50));
    expect(result.current.prefs.splitPercent).toBe(50);
  });
});
