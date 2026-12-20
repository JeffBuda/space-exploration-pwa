/** The part of IndexedDB the script library uses. The browser's database objects satisfy it; tests pass an in-memory fake. */

export interface DbUpgradeEvent {
  readonly oldVersion: number;
}

export interface DbRequest<Result> {
  readonly result: Result;
  readonly error: Error | null;
  addEventListener(type: 'success' | 'error', listener: () => void): void;
}

export interface DbOpenRequest extends DbRequest<DbDatabase> {
  addEventListener(type: 'upgradeneeded', listener: (event: DbUpgradeEvent) => void): void;
  addEventListener(type: 'success' | 'error', listener: () => void): void;
}

export interface DbFactory {
  open(name: string, version: number): DbOpenRequest;
}

export interface DbDatabase {
  createObjectStore(
    name: string,
    options: { readonly keyPath: string }
  ): { createIndex(name: string, keyPath: string): unknown };
  transaction(storeName: string, mode: 'readonly' | 'readwrite'): DbTransaction;
}

export interface DbTransaction {
  readonly error: Error | null;
  objectStore(name: string): DbObjectStore;
  abort(): void;
  addEventListener(type: 'complete' | 'abort', listener: () => void): void;
}

export interface DbObjectStore {
  put(value: unknown): unknown;
  get(key: string): DbRequest<unknown>;
  index(name: string): { getAll(): DbRequest<readonly unknown[]> };
}
