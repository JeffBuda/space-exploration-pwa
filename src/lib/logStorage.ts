/**
 * logStorage.ts — Capped ring buffer (1,000 entries) for state-transition log
 * entries, backed by IndexedDB (`space_idle_logs`) with a synchronous
 * in-memory mirror.
 *
 * Isolated from `space_idle_db` save data so clearing logs never touches
 * player saves. All IndexedDB access is confined to this module. The
 * synchronous mirror (`getLogSnapshotSync`) is updated immediately on every
 * entry/error and hydrated asynchronously on startup, so UI clipboard
 * handlers never `await` IndexedDB inside a user tap.
 *
 * The `action` / `initialSnapshot` fields are typed as `unknown` here because
 * this lib layer must not import from `src/engine` (enforced by eslint
 * boundaries). The concrete `GameAction`/`GameState` typing lives in
 * `src/engine/stateLogger.ts`; the hooks layer casts at the boundary.
 */

import { isRecord } from '@/lib/records';

const DB_NAME = 'space_idle_logs';
const STORE_NAME = 'space_idle_logs';
const VERSION = 1;
const MAX_ENTRIES = 1000;
const MAX_ERRORS = 50;

/** Where the ship was after the action (mirrors the engine's `LogContext`). */
export interface LogContext {
  readonly locationId: string;
  readonly selectedBodyId: string | null;
  readonly hopFromId: string | null;
  readonly hopToId: string | null;
  readonly energy?: number;
  readonly credits?: number;
}

export interface LogEntry {
  seq: number;
  timestampMs: number;
  action: unknown; // GameAction (typed at the hooks boundary)
  fromPhase: string; // GamePhase
  toPhase: string; // GamePhase
  stateDiff: Partial<Record<string, { prev: unknown; next: unknown }>>;
  context?: LogContext;
  executionTimeMs?: number;
}

export interface RuntimeError {
  timestampMs: number;
  message: string;
  type: 'error' | 'unhandledrejection';
}

export interface LogSnapshot {
  entries: readonly LogEntry[];
  initialSnapshot: unknown; // GameState at session/run start
  errors: readonly RuntimeError[];
}

export interface LogStorage {
  appendEntry(entry: LogEntry): void;
  recordError(message: string, type?: RuntimeError['type']): void;
  resetBaseline(snapshot: unknown): void;
  clearLogs(): void;
  getLogSnapshotSync(): LogSnapshot;
  hydrate(): Promise<void>;
}

function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && !!indexedDB;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!isIndexedDBAvailable()) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
    request.onblocked = () => resolve(null);
  });
}

function isLogEntryRecord(value: unknown): value is LogEntry {
  return (
    isRecord(value) &&
    typeof value.seq === 'number' &&
    typeof value.timestampMs === 'number' &&
    typeof value.fromPhase === 'string' &&
    typeof value.toPhase === 'string' &&
    isRecord(value.stateDiff)
  );
}

function isRuntimeErrorRecord(value: unknown): value is RuntimeError {
  return (
    isRecord(value) &&
    typeof value.timestampMs === 'number' &&
    typeof value.message === 'string' &&
    (value.type === 'error' || value.type === 'unhandledrejection')
  );
}

export function createLogStorage(): LogStorage {
  let entries: LogEntry[] = [];
  let initialSnapshot: unknown = null;
  let errors: RuntimeError[] = [];

  const commit = (): Promise<void> =>
    openDatabase().then((db) => {
      if (!db) return;
      return new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(entries, 'ring_buffer');
        store.put(initialSnapshot, 'snapshot');
        store.put(errors, 'errors');
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve(); // IndexedDB failures are non-fatal.
        };
      });
    });

  const enqueuePersist = (): void => {
    void commit().catch(() => {
      // IndexedDB failures are non-fatal: the in-memory mirror remains live.
    });
  };

  return {
    appendEntry(entry: LogEntry): void {
      entries = [...entries, entry];
      if (entries.length > MAX_ENTRIES) {
        entries = entries.slice(entries.length - MAX_ENTRIES);
      }
      enqueuePersist();
    },

    recordError(message: string, type: RuntimeError['type'] = 'error'): void {
      const now =
        typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
      errors = [...errors, { timestampMs: now, message, type }];
      if (errors.length > MAX_ERRORS) {
        errors = errors.slice(errors.length - MAX_ERRORS);
      }
      enqueuePersist();
    },

    resetBaseline(snapshot: unknown): void {
      initialSnapshot = snapshot;
      enqueuePersist();
    },

    clearLogs(): void {
      entries = [];
      initialSnapshot = null;
      errors = [];
      enqueuePersist();
      void openDatabase()
        .then((db) => {
          if (!db) return;
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.clear();
          tx.oncomplete = () => {
            db.close();
          };
        })
        .catch(() => {
          // best-effort
        });
    },

    getLogSnapshotSync(): LogSnapshot {
      return {
        entries: [...entries],
        initialSnapshot,
        errors: [...errors],
      };
    },

    hydrate(): Promise<void> {
      return openDatabase().then((db) => {
        if (!db) return;
        return new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const requests = {
            entries: store.get('ring_buffer'),
            snapshot: store.get('snapshot'),
            errors: store.get('errors'),
          };
          let settled = 0;
          const done = (): void => {
            settled += 1;
            if (settled === 3) {
              db.close();
              resolve();
            }
          };
          requests.entries.onsuccess = () => {
            const raw: unknown = requests.entries.result;
            entries = Array.isArray(raw) ? raw.filter(isLogEntryRecord) : [];
            done();
          };
          requests.snapshot.onsuccess = () => {
            initialSnapshot = requests.snapshot.result;
            done();
          };
          requests.errors.onsuccess = () => {
            const raw: unknown = requests.errors.result;
            errors = Array.isArray(raw) ? raw.filter(isRuntimeErrorRecord) : [];
            done();
          };
          [requests.entries, requests.snapshot, requests.errors].forEach((request) => {
            request.onerror = done;
          });
        });
      });
    },
  };
}

/** Default app-wide log storage singleton. */
export const logStorage = createLogStorage();

/**
 * Synchronous iOS-safe clipboard helper.
 *
 * On iOS Safari PWAs, awaiting an async bridge before
 * `navigator.clipboard.writeText()` throws `NotAllowedError`. This helper
 * invokes `writeText` synchronously inside the tap handler (no await before
 * it), with a hidden `<textarea>` + `document.execCommand('copy')` fallback
 * when the Clipboard API is unavailable.
 */
/** Legacy copy via a hidden `<textarea>`; returns whether the browser reported success. */
function execCommandCopy(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'absolute';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- legacy fallback for browsers without navigator.clipboard
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(textarea);
  return copied;
}

function navigatorClipboard(): Clipboard | undefined {
  // The Clipboard API is missing (or undefined) in insecure contexts and some test environments.
  return typeof navigator === 'undefined' ? undefined : navigator.clipboard;
}

export function copyTextSyncSafe(text: string): void {
  const clipboard = navigatorClipboard();
  if (clipboard) {
    // Issue the write synchronously (fire-and-forget) — iOS-safe when invoked
    // directly from a user tap handler; never await before this point.
    void clipboard.writeText(text).catch(() => {
      // Rejection cannot be detected synchronously here; swallowed to avoid an
      // unhandled rejection. The write was issued synchronously within the tap.
    });
    return;
  }
  execCommandCopy(text);
}

/**
 * Copy `text`, resolving to whether it landed. The write is still issued
 * synchronously inside the caller's tap handler (iOS transient activation);
 * only the outcome is awaited, so callers never claim success early. Falls
 * back to the legacy textarea copy when the Clipboard API is unavailable or
 * rejects (permission denied, insecure context).
 */
export function copyTextToClipboard(text: string): Promise<boolean> {
  const clipboard = navigatorClipboard();
  if (clipboard) {
    return clipboard.writeText(text).then(
      () => true,
      () => execCommandCopy(text)
    );
  }
  return Promise.resolve(execCommandCopy(text));
}
