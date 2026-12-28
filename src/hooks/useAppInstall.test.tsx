import { renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INSTALL_RECORD_KEY } from '@/lib/installRecord';
import { pageStorage, recordAppRun, useAppInstall } from './useAppInstall';

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('useAppInstall', () => {
  it('describes the page it runs on and has no install time before a run was recorded', () => {
    const { result } = renderHook(() => useAppInstall('/space-exploration-pwa/dev/'));
    expect(result.current.install).toMatchObject({
      channel: 'dev',
      address: `${window.location.origin}/space-exploration-pwa/dev/`,
    });
    expect(result.current.installedAt).toBeNull();
  });

  it('reads the time the run was recorded at startup', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    recordAppRun('1.0.23');
    const { result } = renderHook(() => useAppInstall());
    expect(result.current.installedAt).toBe(1_700_000_000_000);
    expect(window.localStorage.getItem(INSTALL_RECORD_KEY)).toContain('1.0.23');
  });

  it('keeps the install time while the same version runs again', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    recordAppRun('1.0.23');
    now.mockReturnValue(9_000);
    recordAppRun('1.0.23');
    expect(renderHook(() => useAppInstall()).result.current.installedAt).toBe(1_000);
  });

  it('sees the bundle root when rendered where there is no page', () => {
    vi.stubGlobal('window', undefined);
    function Probe() {
      return <p>{useAppInstall('/space-exploration-pwa/').install.address}</p>;
    }
    expect(renderToString(<Probe />)).toContain('/space-exploration-pwa/');
  });
});

describe('pageStorage', () => {
  it('is the window localStorage', () => {
    expect(pageStorage()).toBe(window.localStorage);
  });

  it('is nothing without a window', () => {
    vi.stubGlobal('window', undefined);
    expect(pageStorage()).toBeUndefined();
  });

  it('is nothing when the browser blocks storage access', () => {
    vi.stubGlobal('window', {
      get localStorage(): never {
        throw new Error('SecurityError');
      },
    });
    expect(pageStorage()).toBeUndefined();
  });
});
