import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { emptyMemory } from './memory';
import { seededRandom } from './random/mersenne';
import { runProgramWithOptions, type RunReport } from './run';

/**
 * Charter: for any program, the trace is a faithful ledger of the meter. Its records run seq 1..n, its totals are the
 * running sum of the costs, it ends at the instructions the run spent, and asking for it changes nothing else a run
 * reports. Hostile: random loop counts, bodies that allocate and draw, and a budget small enough to cut a run short.
 * Oracle: the run's own usage.instructions.
 */

const BODIES: readonly string[] = [
  'total = total + i',
  'xs = [i, i + 1]',
  'total = total + random.randint(1, 6)',
  'total = len(sorted([i, 3, 1]))',
];

function programOf(count: number, body: string): string {
  return `import random\ndef main():\n    total = 0\n    for i in range(${String(count)}):\n        ${body}\n    return None\n`;
}

function run(source: string, trace: boolean, limit: number): RunReport {
  return runProgramWithOptions(assertAccepted(source), {
    random: seededRandom(5),
    memory: emptyMemory(),
    options: { trace, limits: { instructions: limit } },
  });
}

describe('the instruction trace is a ledger of the meter', () => {
  it('keeps seq, running totals and the final total in step with the usage', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 120 }),
        fc.constantFrom(...BODIES),
        fc.integer({ min: 5, max: 900 }),
        (count, body, limit) => {
          const { trace, usage } = run(programOf(count, body), true, limit);
          const sums = trace.reduce<readonly number[]>(
            (acc, record) => [...acc, (acc.at(-1) ?? 0) + record.cost],
            []
          );
          expect(trace.map((record) => record.seq)).toEqual(trace.map((_, index) => index + 1));
          expect(trace.map((record) => record.total)).toEqual(sums);
          expect(trace.at(-1)?.total ?? 0).toBe(usage.instructions);
        }
      ),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('changes nothing a run reports besides the trace itself', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), fc.constantFrom(...BODIES), (count, body) => {
        const source = programOf(count, body);
        const traced = run(source, true, 900);
        expect({ ...traced, trace: [] }).toEqual(run(source, false, 900));
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});
