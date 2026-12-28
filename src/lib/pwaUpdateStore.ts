/**
 * Tiny external store for "a new app version is waiting". The service worker callback
 * (main.tsx) writes to it and React reads it through `usePwaUpdate`, so no UI state is
 * created before React mounts. It never touches game state or IndexedDB.
 */

/** What one look for a new version found. */
export type UpdateCheckOutcome = 'update-ready' | 'current' | 'offline' | 'failed';

/** What the player is told about their last manual check. */
export type UpdateCheckState = 'idle' | 'checking' | 'current' | 'offline' | 'failed';

export interface PwaUpdateSnapshot {
  readonly updateReady: boolean;
  /** The player tapped Reload and the new worker is taking over; the page restarts when it has. */
  readonly applying: boolean;
  /** A service worker registration exists, so a check can run (never in the dev server). */
  readonly canCheck: boolean;
  readonly check: UpdateCheckState;
  /** Epoch ms of the last look at the server that got an answer; null before the first. */
  readonly lastCheckedAt: number | null;
}

export interface PwaUpdateStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => PwaUpdateSnapshot;
  /** A new service worker is installed and waiting; `apply` activates it and reloads. */
  markUpdateReady: (apply: () => Promise<void> | void) => void;
  /** Activate the waiting service worker (reloads the page). No-op without a waiting update or while applying. */
  applyUpdate: () => void;
  /** Hide the prompt for this page load; the update stays waiting. */
  dismiss: () => void;
  /** Lets `checkForUpdate` look for a new version once the service worker is registered. */
  attachChecker: (check: () => Promise<UpdateCheckOutcome>) => void;
  /** Notes that the server answered a look for a new version at `atMs`. */
  recordCheck: (atMs: number) => void;
  /** Look for a new version now. No-op without a checker or while a check is running. */
  checkForUpdate: () => Promise<void>;
}

const CHECK_STATE_OF: Record<UpdateCheckOutcome, UpdateCheckState> = {
  'update-ready': 'idle',
  current: 'current',
  offline: 'offline',
  failed: 'failed',
};

export function createPwaUpdateStore(): PwaUpdateStore {
  let snapshot: PwaUpdateSnapshot = {
    updateReady: false,
    applying: false,
    canCheck: false,
    check: 'idle',
    lastCheckedAt: null,
  };
  let apply: (() => Promise<void> | void) | null = null;
  let checker: (() => Promise<UpdateCheckOutcome>) | null = null;
  const listeners = new Set<() => void>();

  const publish = (next: PwaUpdateSnapshot): void => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    markUpdateReady: (nextApply) => {
      apply = nextApply;
      if (!snapshot.updateReady) publish({ ...snapshot, updateReady: true });
    },
    applyUpdate: () => {
      if (!apply || snapshot.applying) return;
      publish({ ...snapshot, applying: true });
      Promise.resolve(apply()).catch(() => {
        // Activation failed: keep the prompt so the player can retry; the saved run is untouched.
        publish({ ...snapshot, applying: false });
      });
    },
    dismiss: () => {
      if (snapshot.updateReady) publish({ ...snapshot, updateReady: false });
    },
    attachChecker: (check) => {
      checker = check;
      publish({ ...snapshot, canCheck: true });
    },
    recordCheck: (atMs) => {
      publish({ ...snapshot, lastCheckedAt: atMs });
    },
    checkForUpdate: async () => {
      const run = checker;
      if (!run || snapshot.check === 'checking') return;
      publish({ ...snapshot, check: 'checking' });
      const outcome = await run().catch((): UpdateCheckOutcome => 'failed');
      publish({ ...snapshot, check: CHECK_STATE_OF[outcome] });
    },
  };
}

/** App-wide instance shared by main.tsx (writer) and the React tree (reader). */
export const pwaUpdateStore: PwaUpdateStore = createPwaUpdateStore();
