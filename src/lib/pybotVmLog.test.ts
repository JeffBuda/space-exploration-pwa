import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PYBOT_VM_LOG_MAX_ENTRIES,
  appendPyBotVmLog,
  clearPyBotVmLog,
  configurePyBotVmLogStorage,
  getPyBotVmLogSnapshot,
  hydratePyBotVmLog,
  subscribePyBotVmLog,
  type PyBotVmLogEntry,
} from './pybotVmLog';

describe('pybotVmLog observability store', () => {
  beforeEach(() => {
    configurePyBotVmLogStorage(null);
    clearPyBotVmLog();
  });

  it('appends telemetry entries, notifies subscribers, and caps at PYBOT_VM_LOG_MAX_ENTRIES', () => {
    const listener = vi.fn();
    const unsub = subscribePyBotVmLog(listener);

    appendPyBotVmLog(
      [
        {
          elapsedSeconds: 12,
          entityKind: 'probe',
          entityId: 'probe-1',
          instructions: 420,
          peakStack: 3,
          allocations: 15,
          memoryBytes: 64,
          elapsedMs: 1.5,
          debugEvent: 'breakpoint()',
          message: 'probe step ok',
        },
      ],
      1000
    );

    expect(listener).toHaveBeenCalledTimes(1);
    const snap = getPyBotVmLogSnapshot();
    expect(snap).toHaveLength(1);
    expect(snap[0]).toMatchObject({
      seq: 1,
      timestampMs: 1000,
      entityKind: 'probe',
      entityId: 'probe-1',
      instructions: 420,
      peakStack: 3,
      allocations: 15,
      memoryBytes: 64,
      debugEvent: 'breakpoint()',
    });

    // Cap enforcement
    const bulk = Array.from({ length: PYBOT_VM_LOG_MAX_ENTRIES + 25 }, (_, i) => ({
      elapsedSeconds: i,
      entityKind: 'ship' as const,
      entityId: 'ship',
      instructions: i,
      peakStack: 1,
      allocations: 0,
      memoryBytes: 2,
      elapsedMs: 0.1,
      message: `tick ${i}`,
    }));
    appendPyBotVmLog(bulk, 2000);
    expect(getPyBotVmLogSnapshot()).toHaveLength(PYBOT_VM_LOG_MAX_ENTRIES);
    expect(getPyBotVmLogSnapshot().at(-1)?.message).toBe(`tick ${PYBOT_VM_LOG_MAX_ENTRIES + 24}`);

    unsub();
  });

  it('hydrates valid entries from storage adapter and filters malformed entries', async () => {
    const savedRings: (readonly PyBotVmLogEntry[])[] = [];
    const adapter = {
      load: () =>
        Promise.resolve([
          {
            id: 'pybot-vm-7',
            seq: 7,
            timestampMs: 500,
            elapsedSeconds: 5,
            entityKind: 'check',
            entityId: 'check',
            instructions: 0,
            peakStack: 0,
            allocations: 0,
            memoryBytes: 0,
            elapsedMs: 2.1,
            checkDurationMs: 2.1,
            message: 'Check passed',
          },
          { bogus: true },
        ]),
      save: (ring: readonly PyBotVmLogEntry[]) => {
        savedRings.push(ring);
      },
    };

    configurePyBotVmLogStorage(adapter);
    const hydrated = await hydratePyBotVmLog(adapter);
    expect(hydrated).toHaveLength(1);
    expect(hydrated[0].seq).toBe(7);

    appendPyBotVmLog(
      [
        {
          elapsedSeconds: 10,
          entityKind: 'worker',
          entityId: 'vm-worker',
          instructions: 0,
          peakStack: 0,
          allocations: 0,
          memoryBytes: 0,
          elapsedMs: 0,
          workerReset: true,
          message: 'Worker reset',
        },
      ],
      600
    );
    expect(getPyBotVmLogSnapshot().at(-1)?.seq).toBe(8);
    expect(savedRings.length).toBe(1);
  });
});
