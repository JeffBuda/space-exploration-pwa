import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PYBOT_VM_LOG_MAX_ENTRIES,
  PYBOT_VM_TRACE_RUNS,
  appendPyBotVmLog,
  clearPyBotVmLog,
  configurePyBotVmLogStorage,
  getPyBotVmLogSnapshot,
  hasTrace,
  hydratePyBotVmLog,
  pybotVmTraceText,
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

describe('pybotVmLog instruction traces', () => {
  const trace = [
    { seq: 1, line: 3, col: 5, kind: 'Assign', cost: 1, total: 1 },
    { seq: 2, line: 3, col: 9, kind: 'Constant', cost: 1, total: 2, result: '7' },
  ];
  const run = (n: number, withTrace: readonly (typeof trace)[number][] = trace) => ({
    elapsedSeconds: n,
    entityKind: 'ship' as const,
    entityId: 'autopylot',
    instructions: 2,
    peakStack: 1,
    allocations: 0,
    memoryBytes: 0,
    elapsedMs: 0.1,
    message: `run ${String(n)}`,
    trace: withTrace,
  });
  const plainRun = (n: number) => {
    const { trace: _omitted, ...summary } = run(n);
    return summary;
  };

  beforeEach(() => {
    configurePyBotVmLogStorage(null);
    clearPyBotVmLog();
  });

  it('keeps the trace of only the newest runs, and every summary line', () => {
    const total = PYBOT_VM_TRACE_RUNS + 3;
    Array.from({ length: total }, (_, index) => run(index)).forEach((item) => {
      appendPyBotVmLog([item], 1);
    });
    const ring = getPyBotVmLogSnapshot();
    expect(ring).toHaveLength(total);
    expect(ring.filter(hasTrace).map((entry) => entry.message)).toEqual(
      Array.from({ length: PYBOT_VM_TRACE_RUNS }, (_, index) => `run ${String(index + 3)}`)
    );
  });

  it('counts a run with an empty trace as having none, so it never evicts a real trace', () => {
    appendPyBotVmLog([run(0)], 1);
    Array.from({ length: PYBOT_VM_TRACE_RUNS + 2 }, (_, index) => run(index + 1, [])).forEach(
      (item) => {
        appendPyBotVmLog([item], 1);
      }
    );
    expect(hasTrace(getPyBotVmLogSnapshot()[0])).toBe(true);
    expect(getPyBotVmLogSnapshot().filter(hasTrace)).toHaveLength(1);
  });

  it('never hands a trace to the persistence adapter', () => {
    const saved: (readonly PyBotVmLogEntry[])[] = [];
    configurePyBotVmLogStorage({
      load: () => Promise.resolve(null),
      save: (ring) => {
        saved.push(ring);
      },
    });
    appendPyBotVmLog([run(0), plainRun(1)], 1);
    expect(getPyBotVmLogSnapshot().filter(hasTrace)).toHaveLength(1);
    expect(saved).toHaveLength(1);
    expect(saved[0].every((entry) => !('trace' in entry))).toBe(true);
    expect(saved[0]).toHaveLength(2);
  });

  it('words a trace as lines indented under its summary, and has no text without one', () => {
    appendPyBotVmLog([run(0), plainRun(1)], 1);
    const [traced, plain] = getPyBotVmLogSnapshot();
    expect(pybotVmTraceText(traced).split('\n')).toEqual([
      '  #00001 L3:5      +1  =1     Assign',
      '  #00002 L3:9      +1  =2     Constant              -> 7',
    ]);
    expect(pybotVmTraceText(plain)).toBe('');
  });
});
