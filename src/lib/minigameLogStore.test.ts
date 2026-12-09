import { describe, expect, it } from 'vitest';
import type { StoredAttempt } from './minigameLogExport';
import { RING_SIZE, appendToRing, createMinigameLogStore } from './minigameLogStore';

const attempt = (n: number): StoredAttempt => ({
  at: `t${String(n)}`,
  key: `k${String(n)}`,
  mode: 'LIVE',
  params: {},
  log: { steps: n, events: [] },
});

/** Just enough IndexedDB for the store: one object store of values by key. */
function fakeIndexedDb(): IDBFactory {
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

describe('appendToRing', () => {
  it('keeps the newest attempts, oldest first', () => {
    expect(appendToRing([1, 2, 3], 4, 3)).toEqual([2, 3, 4]);
    expect(appendToRing([], 1)).toEqual([1]);
  });
});

describe('createMinigameLogStore', () => {
  it('reads nothing before anything was recorded', async () => {
    expect(await createMinigameLogStore(fakeIndexedDb()).read('GAME')).toEqual([]);
  });

  it('files attempts under their game and keeps the last 50 of each', async () => {
    const store = createMinigameLogStore(fakeIndexedDb());
    for (let n = 1; n <= RING_SIZE + 5; n += 1) await store.append('A', attempt(n));
    await store.append('B', attempt(1));
    const a = await store.read('A');
    expect(a).toHaveLength(RING_SIZE);
    expect(a[0]).toEqual(attempt(6));
    expect(a.at(-1)).toEqual(attempt(RING_SIZE + 5));
    expect(await store.read('B')).toEqual([attempt(1)]);
  });

  it('clears one game', async () => {
    const store = createMinigameLogStore(fakeIndexedDb());
    await store.append('A', attempt(1));
    await store.clear('A');
    expect(await store.read('A')).toEqual([]);
  });

  it('keeps nothing, and reads empty, without IndexedDB', async () => {
    const store = createMinigameLogStore(undefined);
    await store.append('A', attempt(1));
    expect(await store.read('A')).toEqual([]);
    await store.clear('A');
  });
});
