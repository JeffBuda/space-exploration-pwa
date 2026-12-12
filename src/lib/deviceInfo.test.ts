// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readDeviceInfo } from './deviceInfo';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('readDeviceInfo', () => {
  it('reads the browser, the viewport and the display preferences', () => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) => ({ matches: query.includes('standalone') }) as MediaQueryList
    );
    window.innerWidth = 390;
    window.innerHeight = 844;
    const info = readDeviceInfo();
    expect(info.viewport).toEqual([390, 844]);
    expect(info.userAgent).toBe(navigator.userAgent);
    expect(info.standalone).toBe(true);
    expect(info.reducedMotion).toBe(false);
    expect(info.dpr).toBe(window.devicePixelRatio);
  });
});
