import { createStoreRunner, requestResult } from './indexedDbStore';
import { withStorageNamespace } from './storageNamespace';

/**
 * The Co-Pilot chat's own settings, in their own IndexedDB database: never part of the game
 * state or a save export, so a new run keeps them and a save cannot carry them.
 */
const DB_NAME = withStorageNamespace('space_idle_copilot');
const STORE_NAME = 'prefs';
const VERSION = 1;
const CONFIRMATIONS_KEY = 'confirmations';

export interface CopilotPrefsStore {
  /** Whether the chat asks "Proceed?" before a bigger order. On until the player turns it off. */
  readConfirmations: () => Promise<boolean>;
  saveConfirmations: (enabled: boolean) => Promise<void>;
}

/** A store over `factory`; with no IndexedDB (a private window) it keeps nothing and reads the default. */
export function createCopilotPrefsStore(
  factory: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB
): CopilotPrefsStore {
  const withStore = createStoreRunner(factory, DB_NAME, STORE_NAME, VERSION);
  return {
    readConfirmations: async () => {
      const stored = await withStore('readonly', (store) =>
        requestResult<unknown>(store.get(CONFIRMATIONS_KEY))
      );
      return stored !== false;
    },
    saveConfirmations: async (enabled) => {
      await withStore('readwrite', (store) => requestResult(store.put(enabled, CONFIRMATIONS_KEY)));
    },
  };
}
