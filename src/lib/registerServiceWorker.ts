import type { PwaUpdateStore } from '@/lib/pwaUpdateStore';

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
 * Update checks ride on `visibilitychange` (no timers: iOS throttles them in the background).
 */
export function startServiceWorker({
  register,
  store,
  visibility = document,
  now = () => Date.now(),
  isOnline = () => navigator.onLine,
}: StartServiceWorkerDeps): void {
  const updateSW = register({
    onNeedRefresh: () => store.markUpdateReady(() => updateSW(true)),
    onRegisteredSW: (_swUrl, registration) => {
      if (!registration) return;
      let lastCheckMs = now();
      visibility.addEventListener('visibilitychange', () => {
        if (visibility.visibilityState !== 'visible' || !isOnline()) return;
        if (now() - lastCheckMs < SW_UPDATE_CHECK_MIN_INTERVAL_MS) return;
        lastCheckMs = now();
        registration.update().catch(() => {
          // Offline or server hiccup: the next resume retries.
        });
      });
    },
  });
}
