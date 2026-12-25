/**
 * Separate 200-line IndexedDB ring buffer for PyBot console output (SPEC.md section 7, PB-064).
 * Kept out of the Captain's Log ring so script chatter cannot evict real game history.
 * Backed by a synchronous mirror for `useSyncExternalStore` (zero `useEffect` in UI).
 */

import { isRecord } from '@/lib/records';
import { withStorageNamespace } from '@/lib/storageNamespace';

export type PyBotConsoleKind = 'print' | 'command' | 'fault' | 'lifecycle';

export interface PyBotConsoleEntry {
  readonly id: string;
  readonly seq: number;
  readonly timestampMs: number;
  readonly elapsedSeconds: number;
  readonly kind: PyBotConsoleKind;
  readonly message: string;
}

export const PYBOT_CONSOLE_MAX_LINES = 200;

const DB_NAME = withStorageNamespace('pybot_console_db');
const STORE_NAME = 'entries';
const RING_KEY = 'ring';
const DB_VERSION = 1;

let entries: readonly PyBotConsoleEntry[] = [];
let nextSeq = 1;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && Boolean(indexedDB);
}

function openDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDBAvailable()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

function persistRing(ring: readonly PyBotConsoleEntry[]): void {
  void openDb().then((db) => {
    if (!db) return;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(ring, RING_KEY);
    tx.oncomplete = () => db.close();
  });
}

function isValidEntry(value: unknown): value is PyBotConsoleEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.seq === 'number' &&
    typeof value.timestampMs === 'number' &&
    typeof value.elapsedSeconds === 'number' &&
    typeof value.kind === 'string' &&
    typeof value.message === 'string'
  );
}

export function hydratePyBotConsole(): Promise<readonly PyBotConsoleEntry[]> {
  return openDb().then((db) => {
    if (!db) return entries;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).get(RING_KEY);
      request.onsuccess = () => {
        const raw: unknown = request.result;
        if (Array.isArray(raw)) {
          const valid = raw.filter(isValidEntry).slice(-PYBOT_CONSOLE_MAX_LINES);
          entries = valid;
          nextSeq = valid.reduce((max, item) => Math.max(max, item.seq), 0) + 1;
          notify();
        }
        resolve(entries);
      };
      request.onerror = () => resolve(entries);
      tx.oncomplete = () => db.close();
      tx.onerror = () => resolve(entries);
    });
  });
}

export function subscribePyBotConsole(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPyBotConsoleSnapshot(): readonly PyBotConsoleEntry[] {
  return entries;
}

export function appendPyBotConsole(
  items: readonly {
    readonly kind: PyBotConsoleKind;
    readonly message: string;
    readonly elapsedSeconds: number;
  }[],
  nowMs: number = Date.now()
): void {
  if (items.length === 0) return;
  const added: PyBotConsoleEntry[] = items.map((item) => {
    const seq = nextSeq++;
    return {
      id: `pybot-log-${seq}`,
      seq,
      timestampMs: nowMs,
      elapsedSeconds: item.elapsedSeconds,
      kind: item.kind,
      message: item.message,
    };
  });
  entries = [...entries, ...added].slice(-PYBOT_CONSOLE_MAX_LINES);
  persistRing(entries);
  notify();
}

export function clearPyBotConsole(): void {
  entries = [];
  persistRing(entries);
  notify();
}
