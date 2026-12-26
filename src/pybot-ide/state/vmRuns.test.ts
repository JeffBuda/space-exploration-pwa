import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import { createIdlePyBot } from '@/pybot/runner';
import type { InstructionRecord } from '@/pybot/vm/instructionTrace';
import {
  createSeedGameState,
  DEFAULT_SEED,
  runTrial,
  stepSession,
  type StepSessionResult,
  type TrialOutcome,
} from '../sim/session';
import {
  MAX_VM_RUNS,
  newestFirst,
  vmRunsText,
  vmRunTitle,
  withStepRun,
  withTrialRun,
  type VmRun,
} from './vmRuns';

const SOURCE = 'from pybot.v1 import enter_market\ndef main():\n    return enter_market()\n';

type RanTrial = Extract<TrialOutcome, { readonly status: 'ok' | 'fault' }>;

const traceOf = (count: number): readonly InstructionRecord[] =>
  Array.from({ length: count }, (_, index) => ({
    seq: index + 1,
    line: 3,
    col: 5,
    kind: 'Assign',
    cost: 1,
    total: index + 1,
  }));

function realTrial(): RanTrial {
  const outcome = runTrial(SOURCE, createSeedGameState(DEFAULT_SEED), createIdlePyBot(0));
  if (outcome.status === 'check-error') throw new Error('the sample script must pass Check');
  return outcome;
}

const trialWith = (count: number): TrialOutcome => ({ ...realTrial(), trace: traceOf(count) });

const stepWith = (
  count: number,
  status: StepSessionResult['status'] = 'ok'
): StepSessionResult => ({
  ...stepSession(SOURCE, createSeedGameState(DEFAULT_SEED), createIdlePyBot(0), []),
  status,
  trace: traceOf(count),
});

describe('PyBot IDE VM runs', () => {
  it('keeps a real Trial run with the instructions it spent, and a real Step with its trace', () => {
    const trial = realTrial();
    const [kept] = withTrialRun([], trial);
    expect(kept).toMatchObject({
      id: 1,
      mode: 'trial',
      status: 'ok',
      commandText: 'enter_market()',
    });
    expect(kept.instructions).toBe(trial.usage.instructions);
    expect(kept.trace.at(-1)?.total).toBe(trial.usage.instructions);

    const step = stepSession(SOURCE, createSeedGameState(DEFAULT_SEED), createIdlePyBot(0), []);
    const [stepped] = withStepRun([], step);
    expect(stepped.mode).toBe('step');
    expect(stepped.trace.at(-1)?.total).toBe(stepped.instructions);
  });

  it('keeps nothing for a Check error, an idle Step, or a run that left no trace', () => {
    const checkError = runTrial(
      'def main(:\n',
      createSeedGameState(DEFAULT_SEED),
      createIdlePyBot(0)
    );
    expect(withTrialRun([], checkError)).toEqual([]);
    expect(withStepRun([], stepWith(3, 'idle'))).toEqual([]);
    expect(withStepRun([], stepWith(3, 'check-error'))).toEqual([]);
    expect(withTrialRun([], trialWith(0))).toEqual([]);
    expect(withStepRun([], stepWith(0))).toEqual([]);
  });

  it('keeps a faulted Step so the instructions before the fault can be read', () => {
    const [kept] = withStepRun([], stepWith(4, 'fault'));
    expect(kept.status).toBe('fault');
    expect(kept.trace).toHaveLength(4);
  });

  it('keeps only the newest runs and counts ids up without reusing one', () => {
    const runs = Array.from({ length: MAX_VM_RUNS + 3 }).reduce<readonly VmRun[]>(
      (acc) => withTrialRun(acc, trialWith(2)),
      []
    );
    expect(runs.map((run) => run.id)).toEqual(
      Array.from({ length: MAX_VM_RUNS }, (_, index) => index + 4)
    );
  });

  it('words a run on one line and as indented trace text, newest run first', () => {
    const older = withTrialRun([], trialWith(2));
    const runs = withStepRun(older, stepWith(1));
    expect(newestFirst(runs).map((run) => run.id)).toEqual([2, 1]);
    expect(vmRunTitle(runs[1])).toMatch(/^#2 Step ok enter_market\(\) · \d+ instructions$/);
    const lines = vmRunsText(runs).split('\n');
    expect(lines[0]).toMatch(/^#2 Step ok /);
    expect(lines[1]).toBe('  #00001 L3:5      +1  =1     Assign');
    expect(lines).toContain('');
    expect(lines.at(-1)).toBe('  #00002 L3:5      +1  =2     Assign');
  });

  it('has no text while no run is kept', () => {
    expect(vmRunsText([])).toBe('');
  });

  it('never keeps more than the limit, and ids only count up, for any mix of runs', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 20 }), (sizes) => {
        const runs = sizes.reduce<readonly VmRun[]>(
          (acc, size, index) =>
            index % 2 === 0 ? withTrialRun(acc, trialWith(size)) : withStepRun(acc, stepWith(size)),
          []
        );
        const ids = runs.map((run) => run.id);
        expect(runs.length).toBeLessThanOrEqual(MAX_VM_RUNS);
        expect(ids).toEqual([...ids].sort((a, b) => a - b));
        expect(new Set(ids).size).toBe(ids.length);
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});
