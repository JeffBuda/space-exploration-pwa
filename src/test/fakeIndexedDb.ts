/** Just enough IndexedDB for the single-store databases: one object store of values by key. */
export function fakeIndexedDb(): IDBFactory {
  const data = new Map<string, unknown>();
  let created = false;
  const request = <T>(run: () => T): IDBRequest<T> => {
    const req = {} as IDBRequest<T>;
    queueMicrotask(() => {
      Object.assign(req, { result: run() });
      req.onsuccess?.(new Event('success'));
    });
    return req;
  };
  const objectStore = {
    get: (key: string) => request(() => data.get(key)),
    put: (value: unknown, key: string) => request(() => (data.set(key, value), key)),
    delete: (key: string) => request(() => data.delete(key)),
  };
  const db = {
    objectStoreNames: { contains: () => created },
    createObjectStore: () => {
      created = true;
    },
    transaction: () => ({ objectStore: () => objectStore }),
    close: () => undefined,
  };
  return {
    open: () => {
      const req = { result: db } as unknown as IDBOpenDBRequest;
      queueMicrotask(() => {
        req.onupgradeneeded?.(new Event('upgradeneeded') as IDBVersionChangeEvent);
        req.onsuccess?.(new Event('success'));
      });
      return req;
    },
  } as unknown as IDBFactory;
}
