/**
 * The hard reset for an installed copy that will not update: drop this page's service worker and
 * its cached files, then load everything again from the server. It never touches IndexedDB or
 * localStorage, so the saved run survives.
 */

/** `reloading`: the reset worked and the page is restarting. The others changed nothing that matters. */
export type ForceUpdateOutcome = 'reloading' | 'offline' | 'failed';

/** The slice of a service worker registration the reset uses. */
export interface ForceUpdateRegistration {
  readonly scope: string;
  unregister: () => Promise<boolean>;
}

export interface ForceUpdateDeps {
  /** True when the server answers right now. */
  readonly isReachable: () => Promise<boolean>;
  /** The registration that answers for this page, or null when there is none. */
  readonly findRegistration: () => Promise<ForceUpdateRegistration | null>;
  readonly cacheStorage: Pick<CacheStorage, 'keys' | 'delete'>;
  readonly reload: () => void;
}

const PRECACHE_PREFIX = 'workbox-precache';

/**
 * Workbox names a scope's precache after the scope's full URL, and the evergreen scope is a
 * prefix of the `dev/` and `prod/` ones, so only a name that ends with the whole scope is this one's.
 */
function isPrecacheOf(cacheName: string, scope: string): boolean {
  return cacheName.startsWith(PRECACHE_PREFIX) && cacheName.endsWith(scope);
}

/**
 * Resets the copy of the app this page runs. Nothing is torn down unless the server answers,
 * because an offline reload with no cached files would leave the player without the game. The
 * worker goes first, so a failure part-way leaves a working copy rather than an emptied cache.
 */
export async function forceFreshInstall(deps: ForceUpdateDeps): Promise<ForceUpdateOutcome> {
  try {
    if (!(await deps.isReachable())) return 'offline';
    const registration = await deps.findRegistration();
    if (registration) {
      await registration.unregister();
      const names = await deps.cacheStorage.keys();
      await Promise.all(
        names
          .filter((name) => isPrecacheOf(name, registration.scope))
          .map((name) => deps.cacheStorage.delete(name))
      );
    }
    deps.reload();
    return 'reloading';
  } catch {
    return 'failed';
  }
}

/** The browser's own pieces, for a bundle served from `baseUrl`. */
export function browserForceUpdateDeps(baseUrl: string): ForceUpdateDeps {
  return {
    isReachable: () =>
      fetch(`${baseUrl}sw.js`, { cache: 'no-store' }).then(
        (response) => response.ok,
        () => false
      ),
    findRegistration: async () => (await navigator.serviceWorker.getRegistration()) ?? null,
    cacheStorage: { keys: () => caches.keys(), delete: (name) => caches.delete(name) },
    reload: () => {
      window.location.reload();
    },
  };
}
