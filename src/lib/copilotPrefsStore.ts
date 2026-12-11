/**
 * The Co-Pilot chat's own settings, in their own IndexedDB database: never part of the game
 * state or a save export, so a new run keeps them and a save cannot carry them.
 */
const DB_NAME = 'space_idle_copilot';
const STORE_NAME = 'prefs';
const VERSION = 1;
const CONFIRMATIONS_KEY = 'confirmations';

export interface CopilotPrefsStore {
  /** Whether the chat asks "Proceed?" before a bigger order. On until the player turns it off. */
  readConfirmations: () => Promise<boolean>;
  saveConfirmations: (enabled: boolean) => Promise<void>;
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed'));
    };
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed'));
    };
  });
}

/** A store over `factory`; with no IndexedDB (a private window) it keeps nothing and reads the default. */
export function createCopilotPrefsStore(
  factory: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB
): CopilotPrefsStore {
  const withStore = async <T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => Promise<T>
  ): Promise<T | undefined> => {
    if (!factory) return undefined;
    const db = await openDatabase(factory);
    try {
      return await work(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
    } finally {
      db.close();
    }
  };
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
