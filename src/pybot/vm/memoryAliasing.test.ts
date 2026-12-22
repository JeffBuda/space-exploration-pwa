import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertAcceptedBeyondAliasing,
  assertRejected,
} from '../../../tests/pybot/support/checkAssert';
import { plain } from '../../../tests/pybot/support/plain';
import { seededRandom } from './random/mersenne';
import { runProgram, type RunReport } from './run';
import { dictValue, intValue, listValue, type DictKey, type Value } from './values';

/**
 * Charter S2-8 (L2, SPEC.md section 6, LANGUAGE.md sections 3 and 7, PB-125, PB-031): a list kept in `memory` is changed
 * in place only through `memory[key]`, so no second reference to it can leak. A run never changes the memory it was
 * started with, a returned memory is not changed by the next run, a fault hands back the memory the run began with, and a
 * copy taken with list() stays a separate list. The two ways to keep a second reference that CPython would share are
 * refused by Check, and the VM, run anyway, shows that the refusal is needed.
 * Oracle: the memory value a test builds, compared before and after as plain data; the CPython answers are written by hand.
 */

const start = (route: readonly number[]): Value =>
  dictValue(
    new Map<DictKey, Value>([
      ['route', listValue(route.map(intValue))],
      ['count', intValue(0)],
    ])
  );

const inMain = (...lines: readonly string[]): string =>
  `from pybot.state import memory\ndef main():\n${lines.map((line) => `    ${line}`).join('\n')}\n    return None\n`;

const run = (source: string, memory: Value): RunReport =>
  runProgram(assertAccepted(source), seededRandom(7), memory);

const route = (memory: Value) => (memory.type === 'dict' ? memory.entries.get('route') : undefined);

describe('charter S2-8: a stored list is changed without leaking a reference', () => {
  it('changes the stored list for the script and leaves the memory the run started with alone', () => {
    const before = start([1]);
    const report = run(inMain('memory["route"].append(2)'), before);
    expect(report.outcome.status).toBe('returned');
    expect(plain(route(report.memory) ?? before)).toEqual([1, 2]);
    expect(plain(before)).toEqual(plain(start([1])));
    expect(route(report.memory)).not.toBe(route(before));
  });

  it('changes an item of the stored list the same way', () => {
    const before = start([1, 2]);
    const report = run(inMain('memory["route"][0] = 9'), before);
    expect(plain(route(report.memory) ?? before)).toEqual([9, 2]);
    expect(plain(before)).toEqual(plain(start([1, 2])));
  });

  it('hands the next run a memory that no earlier run can change', () => {
    const first = run(inMain('memory["route"].append(2)'), start([1]));
    const snapshot = plain(first.memory);
    const second = run(inMain('memory["route"].append(3)', 'memory["count"] += 1'), first.memory);
    expect(plain(first.memory)).toEqual(snapshot);
    expect(plain(route(second.memory) ?? first.memory)).toEqual([1, 2, 3]);
  });

  it('gives back the memory the run began with when a later line faults', () => {
    const before = start([1]);
    const report = run(inMain('memory["route"].append(2)', 'x = 1 // 0'), before);
    expect(report.outcome.status).toBe('raised');
    expect(plain(report.memory)).toEqual(plain(start([1])));
  });

  it('keeps a copy taken with list() separate from the stored list', () => {
    const before = start([1]);
    const report = run(
      inMain('copy = list(memory["route"])', 'copy.append(5)', 'memory["route"].append(2)'),
      before
    );
    expect(plain(route(report.memory) ?? before)).toEqual([1, 2]);
  });

  it('keeps two keys apart once the second is a copy of the first', () => {
    const report = run(
      inMain('memory["a"] = [1]', 'memory["b"] = list(memory["a"])', 'memory["a"].append(2)'),
      start([1])
    );
    const entries =
      report.memory.type === 'dict' ? report.memory.entries : new Map<DictKey, Value>();
    expect(plain(entries.get('a') ?? intValue(0))).toEqual([1, 2]);
    expect(plain(entries.get('b') ?? intValue(0))).toEqual([1]);
  });
});

describe('charter S2-8: the references CPython would share are refused, and the VM needs the refusal', () => {
  const shared = inMain('memory["a"] = [1]', 'memory["b"] = memory["a"]', 'memory["a"].append(2)');

  it('refuses to store a stored list under a second key while it is changed in place', () => {
    expect(assertRejected(shared).map((item) => item.code)).toEqual(['alias.memory_read']);
  });

  it('answers differently from CPython there, which CPython shows as b == [1, 2]', () => {
    const report = runProgram(assertAcceptedBeyondAliasing(shared), seededRandom(7), start([1]));
    const entries =
      report.memory.type === 'dict' ? report.memory.entries : new Map<DictKey, Value>();
    expect(plain(entries.get('b') ?? intValue(0))).toEqual([1]);
    expect(plain(entries.get('b') ?? intValue(0))).not.toEqual([1, 2]);
  });

  it('refuses to read a stored list into a name, where CPython would change it through the name', () => {
    const source = inMain('route = memory["route"]', 'route.append(2)');
    expect(assertRejected(source).map((item) => item.code)).toEqual(['alias.shared']);
    const report = runProgram(assertAcceptedBeyondAliasing(source), seededRandom(7), start([1]));
    expect(plain(route(report.memory) ?? intValue(0))).toEqual([1]);
  });
});
