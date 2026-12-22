import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { seededRandom } from './random/mersenne';
import { runProgram, type RunReport } from './run';
import { dictValue, intValue, listValue, strValue, type DictKey, type Value } from './values';

/**
 * Charter S2-6 (SPEC.md section 6, LANGUAGE.md section 7, PB-031, PB-051): a run that returns keeps its memory writes; any
 * fault discards them, and the RNG with them. Every write path (a store, an augmented store, a method call, a shuffle, a
 * write from inside a def) is checked against the JSON-only rule, and the console survives a fault.
 * Hostile: a tuple, NaN, an int key, a function, and two writes that together pass 64 KB.
 * Oracle: the memory a run started with, which a fault must leave deep-equal.
 */

const start = (): Value => dictValue(new Map<DictKey, Value>([['k', intValue(1)]]));

function run(source: string, memory: Value = start()): RunReport {
  return runProgram(assertAccepted(source), seededRandom(7), memory);
}

function raisedAt(report: RunReport) {
  expect(report.outcome.status, 'the run should raise').toBe('raised');
  if (report.outcome.status !== 'raised') {
    throw new Error('unreachable: the assertion above failed');
  }
  return { kind: report.outcome.error.kind, line: report.outcome.error.span.line };
}

function entry(report: RunReport, key: DictKey): Value | undefined {
  return report.memory.type === 'dict' ? report.memory.entries.get(key) : undefined;
}

const inMain = (body: string) =>
  `from pybot.state import memory\ndef main():\n${body}\n    return None\n`;

describe('charter S2-6: a returned run keeps its memory writes', () => {
  it('stores a value into memory when main returns', () => {
    const report = run(inMain('    memory["k"] = 2'));
    expect(report.outcome.status).toBe('returned');
    expect(entry(report, 'k')).toEqual(intValue(2));
  });

  it('writes from inside a def reach memory, because memory is the one global a def may change', () => {
    const report = run(
      'from pybot.state import memory\ndef store(v):\n    memory["x"] = v\n\ndef main():\n    store(3)\n    return None\n'
    );
    expect(entry(report, 'x')).toEqual(intValue(3));
  });

  it('builds a nested list in memory through a name-and-key path', () => {
    const report = run(inMain('    memory["xs"] = [1]\n    memory["xs"].append(2)'));
    expect(entry(report, 'xs')).toEqual(listValue([intValue(1), intValue(2)]));
  });

  it('applies an augmented store to a memory entry', () => {
    const report = run(inMain('    memory["k"] += 4'));
    expect(entry(report, 'k')).toEqual(intValue(5));
  });

  it('updates memory with dict.update and keeps the JSON values it is given', () => {
    const report = run(inMain('    memory.update({"a": 1, "b": "two"})'));
    expect(entry(report, 'a')).toEqual(intValue(1));
    expect(entry(report, 'b')).toEqual(strValue('two'));
  });

  it('shuffles a list stored in memory through the random module', () => {
    const report = run(
      'import random\nfrom pybot.state import memory\n\ndef main():\n    memory["xs"] = [1, 2, 3, 4]\n    random.shuffle(memory["xs"])\n    return None\n'
    );
    expect(entry(report, 'xs')).toMatchObject({ type: 'list' });
  });

  it('stores a key that is the JavaScript name __proto__ as an ordinary key', () => {
    const report = run(inMain('    memory["__proto__"] = 1'));
    expect(entry(report, '__proto__')).toEqual(intValue(1));
    expect(entry(report, 'constructor')).toBeUndefined();
  });

  it('returns memory untouched when main writes nothing', () => {
    const report = run(inMain('    pass'));
    expect(report.memory).toEqual(start());
  });
});

describe('charter S2-6: a faulted run leaves memory and the RNG exactly as they were', () => {
  it('discards a memory write that came before a fault', () => {
    const report = run(inMain('    memory["k"] = 2\n    return 1 // 0'));
    expect(raisedAt(report)).toEqual({ kind: 'ZeroDivisionError', line: 4 });
    expect(report.memory).toEqual(start());
  });

  it('restores the generator when a run drew numbers and then faulted', () => {
    const report = run(
      'import random\n\ndef main():\n    random.random()\n    random.randint(1, 6)\n    return 1 // 0\n'
    );
    expect(report.random).toEqual(seededRandom(7));
  });

  it('keeps the console lines a faulted run printed before the fault', () => {
    const report = run('def main():\n    print("before")\n    return 1 // 0\n');
    expect(report.console).toEqual(['before']);
  });
});

describe('charter S2-6: every write path to memory is checked against the JSON-only rule', () => {
  const faultOf = (source: string) => raisedAt(run(source));

  it('refuses a tuple stored by a plain store, at its line', () => {
    expect(faultOf(inMain('    memory["t"] = (1, 2)'))).toEqual({
      kind: 'MemoryTypeError',
      line: 3,
    });
  });

  it('refuses a tuple stored by setdefault', () => {
    expect(faultOf(inMain('    memory.setdefault("t", (1,))'))).toMatchObject({
      kind: 'MemoryTypeError',
    });
  });

  it('refuses a tuple stored by update', () => {
    expect(faultOf(inMain('    memory.update({"t": (1,)})'))).toMatchObject({
      kind: 'MemoryTypeError',
    });
  });

  it('refuses a tuple appended to a list that lives in memory', () => {
    expect(faultOf(inMain('    memory["xs"] = []\n    memory["xs"].append((1,))'))).toMatchObject({
      kind: 'MemoryTypeError',
    });
  });

  it('refuses a function stored by name, because a function is not JSON', () => {
    expect(faultOf(inMain('    memory["f"] = main'))).toMatchObject({ kind: 'MemoryTypeError' });
  });

  it('refuses NaN, which the run makes from infinity minus infinity', () => {
    expect(faultOf(inMain('    memory["n"] = 1e308 * 10 - 1e308 * 10'))).toMatchObject({
      kind: 'MemoryTypeError',
    });
  });

  it('refuses an int key, because memory is a dict with str keys only', () => {
    expect(faultOf(inMain('    memory[1] = 2'))).toEqual({ kind: 'MemoryTypeError', line: 3 });
  });

  it('refuses a second 40 KB string that takes memory past 64 KB, at the store that does it', () => {
    const source = inMain('    memory["a"] = "x" * 40000\n    memory["b"] = "x" * 40000');
    expect(faultOf(source)).toEqual({ kind: 'MemoryLimit', line: 4 });
  });
});

describe('charter S2-6: the faults on a memory write roll the whole run back', () => {
  it('leaves the first store out of memory when the second store is refused', () => {
    const report = run(inMain('    memory["a"] = 9\n    memory[1] = 2'));
    expect(raisedAt(report).kind).toBe('MemoryTypeError');
    expect(report.memory).toEqual(start());
  });
});
