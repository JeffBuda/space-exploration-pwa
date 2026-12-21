import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PYBOT_CONSOLE_MAX_LINES,
  appendPyBotConsole,
  clearPyBotConsole,
  getPyBotConsoleSnapshot,
  hydratePyBotConsole,
  subscribePyBotConsole,
} from './pybotConsole';

function installFakeIndexedDb(): Map<string, unknown> {
  const data = new Map<string, unknown>();
  const fakeDb = {
    objectStoreNames: { contains: () => false },
    createObjectStore: () => ({}),
    transaction: () => {
      const tx: {
        objectStore: () => unknown;
        oncomplete: (() => void) | null;
        onerror: (() => void) | null;
      } = {
        oncomplete: null,
        onerror: null,
        objectStore: () => ({
          put: (value: unknown, key: string) => {
            data.set(key, value);
            queueMicrotask(() => tx.oncomplete?.());
            return {};
          },
          get: (key: string) => {
            const req: { onsuccess: (() => void) | null; onerror: null; result: unknown } = {
              onsuccess: null,
              onerror: null,
              result: data.get(key),
            };
            queueMicrotask(() => {
              req.onsuccess?.();
              tx.oncomplete?.();
            });
            return req;
          },
        }),
      };
      return tx;
    },
    close: () => {},
  };
  vi.stubGlobal('indexedDB', {
    open: () => {
      const req: {
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
        onerror: null;
        onblocked: null;
        result: unknown;
      } = {
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
        result: fakeDb,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  });
  return data;
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe('pybotConsole 200-line ring buffer', () => {
  beforeEach(async () => {
    installFakeIndexedDb();
    clearPyBotConsole();
    await flush();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('appends entries, persists to IndexedDB, notifies subscribers, and caps at 200 lines', async () => {
    let calls = 0;
    const unsub = subscribePyBotConsole(() => {
      calls += 1;
    });
    appendPyBotConsole([]);
    expect(calls).toBe(0);

    const batch = Array.from({ length: 225 }, (_, i) => ({
      kind: 'print' as const,
      message: `line ${i}`,
      elapsedSeconds: i,
    }));
    appendPyBotConsole(batch, 1000);
    expect(calls).toBe(1);
    const snap = getPyBotConsoleSnapshot();
    expect(snap).toHaveLength(PYBOT_CONSOLE_MAX_LINES);
    expect(snap[0]?.message).toBe('line 25');
    expect(snap.at(-1)?.message).toBe('line 224');

    await flush();
    const hydrated = await hydratePyBotConsole();
    expect(hydrated).toHaveLength(PYBOT_CONSOLE_MAX_LINES);
    expect(hydrated[0]?.message).toBe('line 25');
    unsub();
  });
});
