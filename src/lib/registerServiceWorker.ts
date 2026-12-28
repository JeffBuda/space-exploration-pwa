import { noop } from '@/lib/noop';
import type { PwaUpdateStore, UpdateCheckOutcome } from '@/lib/pwaUpdateStore';

/** Subset of vite-plugin-pwa's `registerSW` options this app uses. */
export interface RegisterSwOptions {
  onNeedRefresh?: () => void;
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
}

/** Shape of `registerSW` from `virtual:pwa-register`; injected so it can be faked in tests. */
export type RegisterSw = (options: RegisterSwOptions) => (reloadPage?: boolean) => Promise<void>;

/** Installed PWAs stay open for days: on resume, look for a new version at most this often. */
export const SW_UPDATE_CHECK_MIN_INTERVAL_MS = 60 * 60 * 1000;

/** The slice of `document` the resume check listens to. */
export interface VisibilitySource {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

/** The slice of a service worker registration an update check reads. */
export type CheckableRegistration = Pick<
  ServiceWorkerRegistration,
  'update' | 'installing' | 'waiting'
>;

/** Resolves once `worker` has left the install phase: it is waiting, active or discarded. */
function installSettled(worker: ServiceWorker): Promise<ServiceWorkerState> {
  return new Promise((resolve) => {
    const settle = (): void => {
      if (worker.state === 'parsed' || worker.state === 'installing') return;
      worker.removeEventListener('statechange', settle);
      resolve(worker.state);
    };
    worker.addEventListener('statechange', settle);
    settle();
  });
}

/**
 * Asks the server whether `sw.js` changed and, if a new worker starts installing, waits for
 * it to finish so the answer is "waiting" or "failed" rather than "still downloading".
 * The browser fetches `sw.js` past the HTTP cache, so a fresh deploy shows up at once.
 */
export async function checkForServiceWorkerUpdate(
  registration: CheckableRegistration,
  isOnline: () => boolean
): Promise<UpdateCheckOutcome> {
  if (!isOnline()) return 'offline';
  try {
    await registration.update();
  } catch {
    return 'failed';
  }
  const incoming = registration.installing;
  if (incoming && (await installSettled(incoming)) === 'redundant') return 'failed';
  return registration.waiting ? 'update-ready' : 'current';
}

export interface StartServiceWorkerDeps {
  register: RegisterSw;
  store: PwaUpdateStore;
  visibility?: VisibilitySource;
  now?: () => number;
  isOnline?: () => boolean;
}

/**
 * Registers the service worker with the "prompt" update strategy: a new version is
 * downloaded in the background and only activated (page reload) once the player agrees
 * through `store.applyUpdate`, so a game session is never reloaded under them.
 *
 * The page looks for a new version when it opens, on resume (at most hourly) and when the
 * player asks from the Game tab. Opening cannot be left to the browser: it may skip its own
 * check when the last one is under a day old, and an installed iPhone app is closed and
 * reopened far more often than that. There are no timers: iOS throttles them in the background.
 */
export function startServiceWorker({
  register,
  store,
  visibility = document,
  now = () => Date.now(),
  isOnline = () => navigator.onLine,
}: StartServiceWorkerDeps): void {
  const markReady = (): void => store.markUpdateReady(() => updateSW(true));
  const updateSW = register({
    onNeedRefresh: markReady,
    onRegisteredSW: (_swUrl, registration) => {
      if (!registration) return;
      let lastCheckMs = Number.NEGATIVE_INFINITY;
      const check = async (): Promise<UpdateCheckOutcome> => {
        lastCheckMs = now();
        const outcome = await checkForServiceWorkerUpdate(registration, isOnline);
        if (outcome === 'update-ready' || outcome === 'current') store.recordCheck(now());
        if (outcome === 'update-ready') markReady();
        return outcome;
      };
      const checkQuietly = (): void => {
        if (isOnline()) check().catch(noop);
      };
      store.attachChecker(check);
      checkQuietly();
      visibility.addEventListener('visibilitychange', () => {
        if (visibility.visibilityState !== 'visible') return;
        if (now() - lastCheckMs < SW_UPDATE_CHECK_MIN_INTERVAL_MS) return;
        checkQuietly();
      });
    },
  });
}
