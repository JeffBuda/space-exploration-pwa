/**
 * Portable ring-buffer store for `PythonVM` observability telemetry
 * (docs/pybot/PLAN.md §5 — Comms -> Log `PythonVM` filter).
 *
 * Records instructions/tick, peak call-stack depth, allocation high-water,
 * `memory` JSON byte size, elapsed ms, fault/drift counts, `Check` duration,
 * worker resets, and in-game `pybot.v1.debug` no-op invocations.
 * Backed by a synchronous mirror for `useSyncExternalStore` (zero `useEffect` in UI)
 * with an injectable persistence port so this module stays 100% platform-portable.
 */
import { isRecord } from '@/lib/records';

export type PyBotVmEntityKind = 'ship' | 'probe' | 'check' | 'worker';

export interface PyBotVmLogEntry {
  readonly id: string;
  readonly seq: number;
  readonly timestampMs: number;
  readonly elapsedSeconds: number;
  readonly entityKind: PyBotVmEntityKind;
  readonly entityId: string;
  readonly instructions: number;
  readonly peakStack: number;
  readonly allocations: number;
  readonly memoryBytes: number;
  readonly elapsedMs: number;
  readonly faultKind?: string;
  readonly checkDurationMs?: number;
  readonly debugEvent?: string;
  readonly workerReset?: boolean;
  readonly message: string;
}

export type PyBotVmLogInput = Omit<PyBotVmLogEntry, 'id' | 'seq' | 'timestampMs'>;

export interface PyBotVmLogStorageAdapter {
  readonly load: () => Promise<readonly unknown[] | null>;
  readonly save: (ring: readonly PyBotVmLogEntry[]) => void;
}

export const PYBOT_VM_LOG_MAX_ENTRIES = 200;

let entries: readonly PyBotVmLogEntry[] = [];
let nextSeq = 1;
let storageAdapter: PyBotVmLogStorageAdapter | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function isValidPyBotVmLogEntry(value: unknown): value is PyBotVmLogEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.seq === 'number' &&
    typeof value.timestampMs === 'number' &&
    typeof value.elapsedSeconds === 'number' &&
    typeof value.entityKind === 'string' &&
    typeof value.entityId === 'string' &&
    typeof value.instructions === 'number' &&
    typeof value.peakStack === 'number' &&
    typeof value.allocations === 'number' &&
    typeof value.memoryBytes === 'number' &&
    typeof value.elapsedMs === 'number' &&
    typeof value.message === 'string'
  );
}

/** Attach a platform persistence adapter (e.g. IndexedDB from `src/hooks/usePersistentGame.ts`). */
export function configurePyBotVmLogStorage(adapter: PyBotVmLogStorageAdapter | null): void {
  storageAdapter = adapter;
}

export function hydratePyBotVmLog(
  adapter: PyBotVmLogStorageAdapter | null = storageAdapter
): Promise<readonly PyBotVmLogEntry[]> {
  if (!adapter) return Promise.resolve(entries);
  return adapter
    .load()
    .then((raw) => {
      if (Array.isArray(raw)) {
        const valid = raw.filter(isValidPyBotVmLogEntry).slice(-PYBOT_VM_LOG_MAX_ENTRIES);
        entries = valid;
        nextSeq = valid.reduce((max, item) => Math.max(max, item.seq), 0) + 1;
        notify();
      }
      return entries;
    })
    .catch(() => entries);
}

export function subscribePyBotVmLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPyBotVmLogSnapshot(): readonly PyBotVmLogEntry[] {
  return entries;
}

export function appendPyBotVmLog(items: readonly PyBotVmLogInput[], nowMs = 0): void {
  if (items.length === 0) return;
  const added: PyBotVmLogEntry[] = items.map((item) => {
    const seq = nextSeq++;
    return {
      ...item,
      id: `pybot-vm-${seq}`,
      seq,
      timestampMs: nowMs,
    };
  });
  entries = [...entries, ...added].slice(-PYBOT_VM_LOG_MAX_ENTRIES);
  storageAdapter?.save(entries);
  notify();
}

export function clearPyBotVmLog(): void {
  entries = [];
  storageAdapter?.save(entries);
  notify();
}
