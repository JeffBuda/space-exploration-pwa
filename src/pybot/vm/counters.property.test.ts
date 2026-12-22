import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { evaluates, faultOf } from '../../../tests/pybot/support/runAssert';
import { seededRandom } from './random/mersenne';
import { runProgram, type RunReport } from './run';
import { dictValue, intValue, type DictKey, type Value } from './values';

/**
 * Charter S2-6 (SPEC.md section 6, PB-031, PB-053): the instruction, allocation and copy counters only go up during a
 * run, so the usage a run reports grows with its work. A fault leaves no trace in the RNG or in memory (a property over
 * random programs). The same program from the same state gives the same answer every time. JavaScript property names
 * (`__proto__`, `constructor`, `toString`, ...) are ordinary dict keys and never reach the JavaScript prototype.
 * Hostile: random numbers of draws and writes before a fault, a thousand identical runs, and the prototype names.
 * Oracle: the run's own counters for a longer program against a shorter one; the state a fault must leave equal to the
 * state the run started from.
 */

function reportOf(source: string, seed = 7, memory: Value = dictValue(new Map())): RunReport {
  return runProgram(assertAccepted(source), seededRandom(seed), memory);
}

function loopOf(count: number): string {
  return `def main():\n    total = 0\n    for i in range(${count}):\n        total = total + i\n    return None\n`;
}

const usageLeq = (low: RunReport['usage'], high: RunReport['usage']): boolean =>
  low.instructions <= high.instructions &&
  low.allocations <= high.allocations &&
  low.copied <= high.copied;

describe('charter S2-6: the usage counters are monotonic in the work a run does', () => {
  it('reports more instructions for a longer loop, never fewer', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 80 }),
        fc.integer({ min: 1, max: 80 }),
        (short, extra) => {
          const low = reportOf(loopOf(short)).usage;
          const high = reportOf(loopOf(short + extra)).usage;
          expect(usageLeq(low, high)).toBe(true);
          expect(high.instructions).toBeGreaterThan(low.instructions);
        }
      ),
      { numRuns: 60 }
    );
  });

  it('counts each copied element of a growing list, so the copy count grows with the appends', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 30 }), (appends) => {
        const source = (n: number) =>
          `def main():\n    xs = []\n${'    xs.append(1)\n'.repeat(n)}    return None\n`;
        const low = reportOf(source(appends)).usage;
        const high = reportOf(source(appends + 1)).usage;
        expect(high.copied).toBeGreaterThan(low.copied);
      }),
      { numRuns: 30 }
    );
  });

  it('never reports negative usage, even for a run that does nothing', () => {
    expect(
      usageLeq(
        { instructions: 0, allocations: 0, copied: 0, peakStack: 0, memoryBytes: 0 },
        reportOf('def main():\n    pass\n').usage
      )
    ).toBe(true);
  });
});

describe('charter S2-6: a fault leaves no trace in the generator or in memory', () => {
  it('restores both the generator and memory for any number of draws and writes before a fault', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 12 }),
        fc.integer({ min: 0, max: 12 }),
        fc.integer({ min: 0, max: 2 ** 20 }),
        (draws, writes, seed) => {
          const body = [
            ...Array.from({ length: draws }, () => '    random.random()'),
            ...Array.from({ length: writes }, (_, index) => `    memory["key${index}"] = ${index}`),
            '    return 1 // 0',
          ].join('\n');
          const source = `import random\nfrom pybot.state import memory\n\ndef main():\n${body}\n`;
          const initial: Value = dictValue(new Map<DictKey, Value>([['kept', intValue(seed)]]));
          const report = reportOf(source, seed, initial);
          expect(report.outcome.status).toBe('raised');
          expect(report.random).toEqual(seededRandom(seed));
          expect(report.memory).toEqual(initial);
        }
      ),
      { numRuns: 120 }
    );
  });
});

describe('charter S2-6: the same program and state give the same answer every time', () => {
  it('returns identical reports from one thousand runs of one program', () => {
    const checked = assertAccepted(
      'import random\nfrom pybot.state import memory\n\ndef main():\n    memory["n"] = random.randint(1, 100)\n    print(random.random())\n    return None\n'
    );
    const snapshot = (report: RunReport) =>
      JSON.stringify({
        status: report.outcome.status,
        memory: report.memory.type === 'dict' ? [...report.memory.entries] : null,
        console: report.console,
        usage: report.usage,
      });
    const start = seededRandom(11);
    const memory = dictValue(new Map());
    const first = snapshot(runProgram(checked, start, memory));
    const repeats = Array.from({ length: 1000 }, () =>
      snapshot(runProgram(checked, start, memory))
    );
    expect(repeats.every((item) => item === first)).toBe(true);
  });
});

describe('charter S2-6: JavaScript property names are inert dict keys', () => {
  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf'])(
    'treats %s as an ordinary key: a literal holds it, and a lookup of a missing one is a KeyError',
    (name) => {
      expect(evaluates(`len({"${name}": 1})`)).toEqual(intValue(1));
      expect(evaluates(`{"${name}": 1}.get("${name}")`)).toEqual(intValue(1));
      expect(faultOf(`{"a": 1}["${name}"]`).kind).toBe('KeyError');
    }
  );
});
