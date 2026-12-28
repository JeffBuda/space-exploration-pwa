import { recordConsoleNote } from '@/lib/consoleBuffer';
import { formatUnknownError } from '@/lib/debugLog';
import { noop } from '@/lib/noop';
import type { PwaUpdateStore, UpdateCheckOutcome } from '@/lib/pwaUpdateStore';

/** Subset of vite-plugin-pwa's `registerSW` options this app uses. */
export interface RegisterSwOptions {
  onNeedRefresh?: () => void;
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
  onRegisterError?: (error: unknown) => void;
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

/**
 * After the waiting worker is told to take over, the page restarts this long later even if the
 * browser never says it took over: a page that no worker controlled when it opened (a first
 * install, or after Force UI Update) gets no `controllerchange`, and must not be left running old
 * code against a new worker.
 */
export const UPDATE_RELOAD_FALLBACK_MS = 3000;

/** The slice of `navigator.serviceWorker` the restart listens to. */
export interface ControllerChangeSource {
  addEventListener: (
    type: 'controllerchange',
    listener: () => void,
    options: { once: boolean }
  ) => void;
}

/** Where the update flow reports what went wrong: the Debug tab's console, which survives a reload. */
export type UpdateNoteSink = (level: 'warn' | 'error', message: string) => void;

export interface ApplyUpdateDeps {
  /** Asks the waiting worker to take over (`registerSW`'s update function). */
  readonly activate: () => Promise<void>;
  readonly serviceWorker: ControllerChangeSource;
  readonly reload: () => void;
  readonly note: UpdateNoteSink;
}

/**
 * Activates the waiting worker and restarts the page once, on the worker taking over or, failing
 * that, after `UPDATE_RELOAD_FALLBACK_MS`. It does not lean on workbox's own reload, which only
 * runs when a worker already controlled the page at load time. A failed activation is noted and
 * rejects, scheduling nothing, so the prompt stays for a retry; a restart by timeout is noted too.
 */
export async function applyWaitingUpdate({
  activate,
  serviceWorker,
  reload,
  note,
}: ApplyUpdateDeps): Promise<void> {
  let restarted = false;
  const restartOnce = (): void => {
    if (restarted) return;
    restarted = true;
    reload();
  };
  serviceWorker.addEventListener('controllerchange', restartOnce, { once: true });
  try {
    await activate();
  } catch (error) {
    note(
      'error',
      `Update: could not ask the waiting worker to take over (${formatUnknownError(error)})`
    );
    throw error;
  }
  setTimeout(() => {
    if (restarted) return;
    note(
      'warn',
      `Update: the new worker did not report taking over within ${String(UPDATE_RELOAD_FALLBACK_MS)} ms, so the page restarted anyway.`
    );
    restartOnce();
  }, UPDATE_RELOAD_FALLBACK_MS);
}

export interface StartServiceWorkerDeps {
  register: RegisterSw;
  store: PwaUpdateStore;
  serviceWorker?: ControllerChangeSource;
  reload?: () => void;
  note?: UpdateNoteSink;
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
  serviceWorker = navigator.serviceWorker,
  reload = () => {
    window.location.reload();
  },
  note = recordConsoleNote,
}: StartServiceWorkerDeps): void {
  const markReady = (): void =>
    store.markUpdateReady(() =>
      applyWaitingUpdate({ activate: () => updateSW(true), serviceWorker, reload, note })
    );
  const updateSW = register({
    onNeedRefresh: markReady,
    onRegisterError: (error) => {
      note('error', `Service worker registration failed (${formatUnknownError(error)})`);
    },
    onRegisteredSW: (_swUrl, registration) => {
      if (!registration) return;
      let lastCheckMs = Number.NEGATIVE_INFINITY;
      const check = async (): Promise<UpdateCheckOutcome> => {
        lastCheckMs = now();
        const outcome = await checkForServiceWorkerUpdate(registration, isOnline);
        if (outcome === 'update-ready' || outcome === 'current') store.recordCheck(now());
        if (outcome === 'update-ready') markReady();
        if (outcome === 'failed')
          note('warn', 'Update check failed: the new version could not be fetched or installed.');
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
