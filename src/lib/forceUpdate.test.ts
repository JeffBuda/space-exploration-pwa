import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  browserForceUpdateDeps,
  forceFreshInstall,
  type ForceUpdateDeps,
  type ForceUpdateRegistration,
} from './forceUpdate';

const SITE = 'https://example.github.io/space-exploration-pwa/';

/** What happened, in order, so a test can say the worker is dropped before the cache. */
function setup({
  reachable = true,
  scope = SITE,
  cacheNames = [],
  registered = true,
}: {
  reachable?: boolean;
  scope?: string;
  cacheNames?: string[];
  registered?: boolean;
} = {}) {
  const calls: string[] = [];
  const registration: ForceUpdateRegistration = {
    scope,
    unregister: vi.fn(() => {
      calls.push('unregister');
      return Promise.resolve(true);
    }),
  };
  const deps = {
    isReachable: vi.fn(() => Promise.resolve(reachable)),
    findRegistration: vi.fn(() => Promise.resolve(registered ? registration : null)),
    cacheStorage: {
      keys: vi.fn(() => Promise.resolve(cacheNames)),
      delete: vi.fn((name: string) => {
        calls.push(`delete ${name}`);
        return Promise.resolve(true);
      }),
    },
    reload: vi.fn(() => {
      calls.push('reload');
    }),
  } satisfies ForceUpdateDeps;
  return { deps, registration, calls };
}

describe('forceFreshInstall', () => {
  it('drops the worker, then its cache, then reloads', async () => {
    const { deps, calls } = setup({ cacheNames: [`workbox-precache-v2-${SITE}`] });
    await expect(forceFreshInstall(deps)).resolves.toBe('reloading');
    expect(calls).toEqual(['unregister', `delete workbox-precache-v2-${SITE}`, 'reload']);
  });

  it('changes nothing while the server cannot be reached', async () => {
    const { deps, registration } = setup({
      reachable: false,
      cacheNames: ['workbox-precache-v2-x'],
    });
    await expect(forceFreshInstall(deps)).resolves.toBe('offline');
    expect(registration.unregister).not.toHaveBeenCalled();
    expect(deps.cacheStorage.delete).not.toHaveBeenCalled();
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it("deletes only this scope's precache, never another channel's or the voice cache", async () => {
    const { deps } = setup({
      cacheNames: [
        `workbox-precache-v2-${SITE}`,
        `workbox-precache-v2-${SITE}dev/`,
        `workbox-precache-v2-${SITE}prod/1.0.1/`,
        'voice-runtime',
        'transformers-cache',
      ],
    });
    await forceFreshInstall(deps);
    expect(deps.cacheStorage.delete).toHaveBeenCalledTimes(1);
    expect(deps.cacheStorage.delete).toHaveBeenCalledWith(`workbox-precache-v2-${SITE}`);
  });

  it('clears the dev channel without touching the evergreen one', async () => {
    const { deps } = setup({
      scope: `${SITE}dev/`,
      cacheNames: [`workbox-precache-v2-${SITE}`, `workbox-precache-v2-${SITE}dev/`],
    });
    await forceFreshInstall(deps);
    expect(deps.cacheStorage.delete).toHaveBeenCalledTimes(1);
    expect(deps.cacheStorage.delete).toHaveBeenCalledWith(`workbox-precache-v2-${SITE}dev/`);
  });

  it('just reloads when no service worker answers for the page', async () => {
    const { deps } = setup({ registered: false, cacheNames: [`workbox-precache-v2-${SITE}`] });
    await expect(forceFreshInstall(deps)).resolves.toBe('reloading');
    expect(deps.cacheStorage.keys).not.toHaveBeenCalled();
    expect(deps.reload).toHaveBeenCalledTimes(1);
  });

  it('fails without reloading or emptying the cache when the worker cannot be dropped', async () => {
    const { deps, registration } = setup({ cacheNames: [`workbox-precache-v2-${SITE}`] });
    vi.mocked(registration.unregister).mockRejectedValue(new Error('busy'));
    await expect(forceFreshInstall(deps)).resolves.toBe('failed');
    expect(deps.cacheStorage.delete).not.toHaveBeenCalled();
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('fails when the server check itself throws', async () => {
    const { deps } = setup();
    deps.isReachable.mockRejectedValue(new Error('boom'));
    await expect(forceFreshInstall(deps)).resolves.toBe('failed');
    expect(deps.reload).not.toHaveBeenCalled();
  });
});

describe('browserForceUpdateDeps', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks the bundle own sw.js past the HTTP cache to see whether the server answers', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    await expect(browserForceUpdateDeps('/space-exploration-pwa/dev/').isReachable()).resolves.toBe(
      true
    );
    expect(fetchMock).toHaveBeenCalledWith('/space-exploration-pwa/dev/sw.js', {
      cache: 'no-store',
    });
  });

  it('treats an error status or a failed request as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    await expect(browserForceUpdateDeps('/').isReachable()).resolves.toBe(false);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(browserForceUpdateDeps('/').isReachable()).resolves.toBe(false);
  });

  it('finds the registration that answers for the page, or none', async () => {
    const registration = { scope: SITE, unregister: vi.fn() };
    const getRegistration = vi
      .fn()
      .mockResolvedValueOnce(registration)
      .mockResolvedValueOnce(undefined);
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });
    const deps = browserForceUpdateDeps('/');
    await expect(deps.findRegistration()).resolves.toBe(registration);
    await expect(deps.findRegistration()).resolves.toBeNull();
  });

  it('reads the page cache storage when it is used, so a missing one fails inside the reset', async () => {
    const deps = browserForceUpdateDeps('/');
    expect(() => deps.cacheStorage.keys()).toThrow();
    const cacheStorage = {
      keys: vi.fn().mockResolvedValue(['a']),
      delete: vi.fn().mockResolvedValue(true),
    };
    vi.stubGlobal('caches', cacheStorage);
    await expect(deps.cacheStorage.keys()).resolves.toEqual(['a']);
    await expect(deps.cacheStorage.delete('a')).resolves.toBe(true);
    expect(cacheStorage.delete).toHaveBeenCalledWith('a');
  });

  it('reloads the window', () => {
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload } });
    browserForceUpdateDeps('/').reload();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
