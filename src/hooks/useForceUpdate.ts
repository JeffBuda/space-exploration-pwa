import { useCallback, useState } from 'react';
import {
  forceFreshInstall,
  type ForceUpdateDeps,
  type ForceUpdateOutcome,
} from '@/lib/forceUpdate';

/** `working` lasts until the page restarts; the others say why nothing changed. */
export type ForceUpdateState = 'idle' | 'working' | 'offline' | 'failed';

export interface UseForceUpdateReturn {
  state: ForceUpdateState;
  start: () => void;
}

/** The browser's own pieces for a bundle served from `baseUrl`; each is read only when used. */
function browserDeps(baseUrl: string): ForceUpdateDeps {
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

const resetBundleCopy = (): Promise<ForceUpdateOutcome> =>
  forceFreshInstall(browserDeps(import.meta.env.BASE_URL));

/** React binding over the forced reset (injectable for tests and stories). */
export function useForceUpdate(
  reset: () => Promise<ForceUpdateOutcome> = resetBundleCopy
): UseForceUpdateReturn {
  const [state, setState] = useState<ForceUpdateState>('idle');
  const start = useCallback(() => {
    setState('working');
    void reset().then((outcome) => {
      if (outcome !== 'reloading') setState(outcome);
    });
  }, [reset]);
  return { state, start };
}
