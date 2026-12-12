/** The IndexedDB plumbing shared by the small single-store databases (minigame logs, chat prefs). */

function openDatabase(
  factory: IDBFactory,
  dbName: string,
  storeName: string,
  version: number
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(dbName, version);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName);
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

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed'));
    };
  });
}

export type WithStore = <T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => Promise<T>
) => Promise<T | undefined>;

/** Runs `work` on the one object store of a database, then closes it; with no `factory` it does nothing. */
export function createStoreRunner(
  factory: IDBFactory | undefined,
  dbName: string,
  storeName: string,
  version: number
): WithStore {
  return async (mode, work) => {
    if (!factory) return undefined;
    const db = await openDatabase(factory, dbName, storeName, version);
    try {
      return await work(db.transaction(storeName, mode).objectStore(storeName));
    } finally {
      db.close();
    }
  };
}
