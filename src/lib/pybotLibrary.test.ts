import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STARTER_SCRIPTS,
  deletePyBotScript,
  findPyBotScriptByName,
  getPyBotLibrarySnapshot,
  hydratePyBotLibrary,
  importPyBotScriptText,
  resetPyBotLibraryForTests,
  savePyBotScript,
  subscribePyBotLibrary,
} from './pybotLibrary';

function installFakeIndexedDb(): void {
  const rows = new Map<string, unknown>();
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
          put: (value: { id: string }) => {
            rows.set(value.id, value);
            queueMicrotask(() => tx.oncomplete?.());
            return {};
          },
          delete: (id: string) => {
            rows.delete(id);
            queueMicrotask(() => tx.oncomplete?.());
            return {};
          },
          getAll: () => {
            const req: { onsuccess: (() => void) | null; onerror: null; result: unknown } = {
              onsuccess: null,
              onerror: null,
              result: [...rows.values()],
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
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe('pybotLibrary IndexedDB store', () => {
  beforeEach(() => {
    installFakeIndexedDb();
    resetPyBotLibraryForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('includes built-in starter scripts with explicit imports only (zero wildcard imports)', () => {
    expect(getPyBotLibrarySnapshot().length).toBeGreaterThanOrEqual(STARTER_SCRIPTS.length);
    expect(findPyBotScriptByName('Starter Miner')?.id).toBe('starter-miner');
    expect(findPyBotScriptByName('starter-miner')?.name).toBe('Auto-Miner & Port Seller');
    expect(findPyBotScriptByName('Recon Probe Default')?.id).toBe('starter-recon-probe');
    expect(findPyBotScriptByName('   ')).toBeUndefined();
    for (const starter of STARTER_SCRIPTS) {
      expect(starter.source).not.toContain('import *');
    }
  });

  it('saves, imports, persists to IndexedDB, and deletes custom scripts while protecting starters', async () => {
    let notified = 0;
    const unsub = subscribePyBotLibrary(() => {
      notified += 1;
    });
    const saved = savePyBotScript({
      name: 'My Scout',
      source: 'def main():\n    return None\n',
    });
    expect(saved.ok).toBe(true);
    expect(notified).toBeGreaterThan(0);

    const importedJson = importPyBotScriptText(
      JSON.stringify({
        name: 'From IDE',
        source: 'def main():\n    return dock()\n',
        languageVersion: 1,
      })
    );
    expect(importedJson.ok).toBe(true);

    const importedRaw = importPyBotScriptText('def main():\n    return None\n', 'Raw Paste');
    expect(importedRaw.ok).toBe(true);

    expect(importPyBotScriptText('   ').ok).toBe(false);
    expect(importPyBotScriptText('{bad json', 'Fallback').ok).toBe(true);
    expect(savePyBotScript({ name: '   ', source: 'def main():\n    return None\n' }).ok).toBe(
      false
    );
    expect(savePyBotScript({ name: 'TooBig', source: 'a'.repeat(40_000) }).ok).toBe(false);

    const rejectedVersion = savePyBotScript({
      name: 'Future',
      source: 'def main():\n    return None\n',
      languageVersion: 99,
    });
    expect(rejectedVersion.ok).toBe(false);

    await flush();
    const hydrated = await hydratePyBotLibrary();
    expect(hydrated.some((s) => s.id === 'starter-miner')).toBe(true);
    expect(hydrated.some((s) => s.name === 'My Scout')).toBe(true);
    deletePyBotScript('starter-miner');
    expect(findPyBotScriptByName('Starter Miner')).toBeDefined();

    if (saved.ok) {
      deletePyBotScript(saved.script.id);
      await flush();
      expect(findPyBotScriptByName('My Scout')).toBeUndefined();
    }
    unsub();
  });
});
