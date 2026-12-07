/**
 * Tiny external store for "a new app version is waiting". The service worker callback
 * (main.tsx) writes to it and React reads it through `usePwaUpdate`, so no UI state is
 * created before React mounts. It never touches game state or IndexedDB.
 */

export interface PwaUpdateSnapshot {
  readonly updateReady: boolean;
}

export interface PwaUpdateStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => PwaUpdateSnapshot;
  /** A new service worker is installed and waiting; `apply` activates it and reloads. */
  markUpdateReady: (apply: () => Promise<void> | void) => void;
  /** Activate the waiting service worker (reloads the page). No-op without a waiting update. */
  applyUpdate: () => void;
  /** Hide the prompt for this page load; the update stays waiting. */
  dismiss: () => void;
}

export function createPwaUpdateStore(): PwaUpdateStore {
  let snapshot: PwaUpdateSnapshot = { updateReady: false };
  let apply: (() => Promise<void> | void) | null = null;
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
      publish({ updateReady: true });
    },
    applyUpdate: () => {
      if (!apply) return;
      Promise.resolve(apply()).catch(() => {
        // Activation failed: keep the prompt so the player can retry; the saved run is untouched.
      });
    },
    dismiss: () => {
      if (snapshot.updateReady) publish({ updateReady: false });
    },
  };
}

/** App-wide instance shared by main.tsx (writer) and the React tree (reader). */
export const pwaUpdateStore: PwaUpdateStore = createPwaUpdateStore();
