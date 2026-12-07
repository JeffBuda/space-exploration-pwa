import { useSyncExternalStore } from 'react';
import { pwaUpdateStore, type PwaUpdateStore } from '@/lib/pwaUpdateStore';

export interface UsePwaUpdateReturn {
  /** A new app version is installed and waiting for the player to reload. */
  updateReady: boolean;
  applyUpdate: () => void;
  dismiss: () => void;
}

/** React binding over the PWA update store (injectable for tests and stories). */
export function usePwaUpdate(store: PwaUpdateStore = pwaUpdateStore): UsePwaUpdateReturn {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return {
    updateReady: snapshot.updateReady,
    applyUpdate: store.applyUpdate,
    dismiss: store.dismiss,
  };
}
