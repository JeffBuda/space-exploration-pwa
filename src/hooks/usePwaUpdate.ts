import { useSyncExternalStore } from 'react';
import { pwaUpdateStore, type PwaUpdateStore, type UpdateCheckState } from '@/lib/pwaUpdateStore';

export interface UsePwaUpdateReturn {
  /** A new app version is installed and waiting for the player to reload. */
  updateReady: boolean;
  /** Reload was tapped and the new version is taking over. */
  applying: boolean;
  applyUpdate: () => void;
  dismiss: () => void;
  /** The service worker is registered, so `checkForUpdate` can look for a new version. */
  canCheck: boolean;
  /** What the last manual check found. */
  checkState: UpdateCheckState;
  checkForUpdate: () => void;
  /** Epoch ms of the last look at the server that got an answer, or null. */
  lastCheckedAt: number | null;
}

/** React binding over the PWA update store (injectable for tests and stories). */
export function usePwaUpdate(store: PwaUpdateStore = pwaUpdateStore): UsePwaUpdateReturn {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return {
    updateReady: snapshot.updateReady,
    applying: snapshot.applying,
    applyUpdate: store.applyUpdate,
    dismiss: store.dismiss,
    canCheck: snapshot.canCheck,
    checkState: snapshot.check,
    lastCheckedAt: snapshot.lastCheckedAt,
    checkForUpdate: () => {
      void store.checkForUpdate();
    },
  };
}
