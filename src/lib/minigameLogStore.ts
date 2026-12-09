/**
 * The ring of the last attempts per game, in its own IndexedDB database: never part of the game
 * state or the save export, so clearing it cannot touch a save and a save cannot carry it.
 */
import { isStoredAttempt, type StoredAttempt } from './minigameLogExport';

const DB_NAME = 'space_idle_minigame_logs';
const STORE_NAME = 'attempts';
const VERSION = 1;
export const RING_SIZE = 50;

/** `attempts` with `next` last, keeping only the newest `size`. */
export function appendToRing<T>(attempts: readonly T[], next: T, size = RING_SIZE): readonly T[] {
  return [...attempts, next].slice(-size);
}

export interface MinigameLogStore {
  append: (kind: string, attempt: StoredAttempt) => Promise<void>;
  read: (kind: string) => Promise<readonly StoredAttempt[]>;
  clear: (kind: string) => Promise<void>;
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

async function readRing(store: IDBObjectStore, kind: string): Promise<readonly StoredAttempt[]> {
  const value: unknown = await requestResult(store.get(kind));
  return Array.isArray(value) ? value.filter(isStoredAttempt) : [];
}

/** A store over `factory`; with no IndexedDB (a private window) it keeps nothing and reads empty. */
export function createMinigameLogStore(
  factory: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB
): MinigameLogStore {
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
    append: async (kind, attempt) => {
      await withStore('readwrite', async (store) => {
        const ring = appendToRing(await readRing(store, kind), attempt);
        await requestResult(store.put(ring, kind));
      });
    },
    read: async (kind) => (await withStore('readonly', (store) => readRing(store, kind))) ?? [],
    clear: async (kind) => {
      await withStore('readwrite', (store) => requestResult(store.delete(kind)));
    },
  };
}
