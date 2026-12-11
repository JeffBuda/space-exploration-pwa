interface FakeRequest {
  result?: unknown;
  onsuccess?: ((event: Event) => void) | null;
  onupgradeneeded?: ((event: Event) => void) | null;
}

/** Just enough IndexedDB for the single-store databases: one object store of values by key. */
export function fakeIndexedDb(): IDBFactory {
  const data = new Map<string, unknown>();
  let created = false;
  const request = (run: () => unknown): FakeRequest => {
    const req: FakeRequest = {};
    queueMicrotask(() => {
      req.result = run();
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
  const open = (_name: string, _version?: number): FakeRequest => {
    const req: FakeRequest = { result: db };
    queueMicrotask(() => {
      req.onupgradeneeded?.(new Event('upgradeneeded'));
      req.onsuccess?.(new Event('success'));
    });
    return req;
  };
  return { open } as IDBFactory;
}
