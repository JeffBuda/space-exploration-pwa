import { describe, expect, it } from 'vitest';
import { createCopilotPrefsStore } from './copilotPrefsStore';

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

describe('createCopilotPrefsStore', () => {
  it('asks for confirmation until the player turns it off', async () => {
    expect(await createCopilotPrefsStore(fakeIndexedDb()).readConfirmations()).toBe(true);
  });

  it('remembers that confirmations were turned off, and on again', async () => {
    const store = createCopilotPrefsStore(fakeIndexedDb());
    await store.saveConfirmations(false);
    expect(await store.readConfirmations()).toBe(false);
    await store.saveConfirmations(true);
    expect(await store.readConfirmations()).toBe(true);
  });

  it('keeps nothing, and reads the default, without IndexedDB', async () => {
    const store = createCopilotPrefsStore(undefined);
    await store.saveConfirmations(false);
    expect(await store.readConfirmations()).toBe(true);
  });
});
