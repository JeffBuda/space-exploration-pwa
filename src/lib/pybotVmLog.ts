/**
 * Portable ring-buffer store for `PythonVM` observability telemetry
 * (docs/pybot/PLAN.md §5 — Comms -> Log `PythonVM` filter).
 *
 * Records instructions/tick, peak call-stack depth, allocation high-water,
 * `memory` JSON byte size, elapsed ms, fault/drift counts, `Check` duration,
 * worker resets, and in-game `pybot.v1.debug` no-op invocations.
 * The newest `PYBOT_VM_TRACE_RUNS` runs also keep their per-instruction trace, in memory only.
 * Backed by a synchronous mirror for `useSyncExternalStore` (zero `useEffect` in UI)
 * with an injectable persistence port so this module stays 100% platform-portable.
 */
import { isRecord } from '@/lib/records';
import type { InstructionRecord } from '@/pybot/vm/instructionTrace';
import { formatTrace } from '@/pybot/vm/traceFormat';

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
  /** Every metered charge of the run. Held for the newest runs only; empty or absent otherwise. */
  readonly trace?: readonly InstructionRecord[];
  readonly message: string;
}

export type PyBotVmLogInput = Omit<PyBotVmLogEntry, 'id' | 'seq' | 'timestampMs'>;

export interface PyBotVmLogStorageAdapter {
  readonly load: () => Promise<readonly unknown[] | null>;
  readonly save: (ring: readonly PyBotVmLogEntry[]) => void;
}

export const PYBOT_VM_LOG_MAX_ENTRIES = 200;

/** How many of the newest runs keep their instruction trace; older runs keep only their summary line. */
export const PYBOT_VM_TRACE_RUNS = 5;

let entries: readonly PyBotVmLogEntry[] = [];
let nextSeq = 1;
let storageAdapter: PyBotVmLogStorageAdapter | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function hasTrace(entry: PyBotVmLogEntry): boolean {
  return entry.trace !== undefined && entry.trace.length > 0;
}

function withoutTrace(entry: PyBotVmLogEntry): PyBotVmLogEntry {
  if (entry.trace === undefined) return entry;
  const { trace: _dropped, ...summary } = entry;
  return summary;
}

function keepRecentTraces(ring: readonly PyBotVmLogEntry[]): readonly PyBotVmLogEntry[] {
  const traced = ring.filter(hasTrace);
  const stale = new Set(traced.slice(0, -PYBOT_VM_TRACE_RUNS).map((entry) => entry.id));
  return stale.size === 0
    ? ring
    : ring.map((entry) => (stale.has(entry.id) ? withoutTrace(entry) : entry));
}

/** The trace of one run as pasteable lines, indented under its summary line; empty when it has none. */
export function pybotVmTraceText(entry: PyBotVmLogEntry): string {
  if (entry.trace === undefined || entry.trace.length === 0) return '';
  return formatTrace(entry.trace)
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n');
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
  entries = keepRecentTraces([...entries, ...added].slice(-PYBOT_VM_LOG_MAX_ENTRIES));
  storageAdapter?.save(entries.map(withoutTrace));
  notify();
}

export function clearPyBotVmLog(): void {
  entries = [];
  storageAdapter?.save(entries);
  notify();
}
