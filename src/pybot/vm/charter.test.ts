import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { evaluates, faultOf, raisedBy, runAccepted } from '../../../tests/pybot/support/runAssert';
import { runWithConsole } from './run';
import { boolValue, floatValue, intValue, listValue, strValue } from './values';

const lazyRangeSource =
  'def main():\n    found = None\n    for i in range(10 ** 9):\n        if i > 2:\n            found = i\n            break\n    return found\n';

/**
 * Charter for S2-2 to S2-6 (PLAN.md Phase 2). S2-1 delivers the evaluator, the value tags, metering and the error model;
 * the behaviours below belong to the later stories, so they are written here as named tests now.
 * Until a story lands, its test pins the honest fault the VM gives today (NotYetSupported, or NameError for a missing
 * builtin). When a story lands, its line is rewritten to assert the real behaviour in the same PR, and the golden
 * ownership table in golden.test.ts moves the matching cases to that story.
 * Oracle: CPython 3.12, the golden corpus and the story text in PLAN.md.
 */

describe('charter S2-2: numbers behave exactly like Python', () => {
  it('floors -7 // 2 to -4 and takes the divisor sign in -7 % 3, which is 2', () => {
    expect(evaluates('-7 // 2')).toEqual(intValue(-4));
    expect(evaluates('-7 % 3')).toEqual(intValue(2));
  });

  it('keeps 2 ** 10 an exact int and refuses the float and negative exponents Math.pow would need', () => {
    expect(evaluates('2 ** 10')).toEqual(intValue(1024));
    expect(faultOf('2 ** -1').kind).toBe('NotYetSupported');
  });

  it('rounds halves to the even number, so round(2.5) is 2 and round(3.5) is 4', () => {
    expect(evaluates('round(2.5)')).toEqual(intValue(2));
    expect(evaluates('round(3.5)')).toEqual(intValue(4));
  });

  it('prints a float the CPython way, so str(1e16) is 1e+16', () => {
    expect(evaluates('str(1e16)')).toEqual(strValue('1e+16'));
  });
});

describe('charter S2-3: strings, lists, tuples, dicts and their methods', () => {
  it('raises IndexError for an index past the end and counts negative indexes from the end', () => {
    expect(raisedBy('def main():\n    return [1][1]\n')).toMatchObject({ kind: 'IndexError' });
    expect(evaluates('[1, 2, 3][-1]')).toEqual(intValue(3));
  });

  it('changes a list through its name: append rebuilds the list and rebinds the name', () => {
    const source = 'def main():\n    xs = [1]\n    xs.append(2)\n    return xs\n';
    expect(runAccepted(source)).toEqual({
      status: 'returned',
      value: listValue([intValue(1), intValue(2)]),
    });
  });

  it('gives the text of a list as Python does, so str([1, "a"]) is [1, \'a\']', () => {
    expect(evaluates('str([1, "a"])')).toEqual(strValue("[1, 'a']"));
  });

  it('refuses a repeat that would pass the string cap before allocating it', () => {
    expect(faultOf('"x" * 1000000000').kind).toBe('MemoryLimit');
  });

  it('answers membership with in for a list, a string and a dict key', () => {
    expect(evaluates('[1 in [1], "b" in "abc", 2 in {1: 1}]')).toEqual(
      listValue([boolValue(true), boolValue(true), boolValue(false)])
    );
  });

  it('refuses to change a list reached through a call result, which Python would share', () => {
    const source = 'def main():\n    d = {"k": [1]}\n    d.get("k").append(2)\n    return d\n';
    expect(raisedBy(source).kind).toBe('NotYetSupported');
  });
});

describe('charter S2-4: builtins, math and the import whitelist', () => {
  it('prints a line to the console, and the line survives a fault that comes after it', () => {
    const source = 'def main():\n    print("before", 1)\n    return [][0]\n';
    const report = runWithConsole(assertAccepted(source));
    expect(report.console).toEqual(['before 1']);
    expect(report.outcome).toMatchObject({ status: 'raised', error: { kind: 'IndexError' } });
  });

  it('counts a range lazily, so a loop that breaks early over range(10**9) runs within the budget', () => {
    expect(runAccepted(lazyRangeSource).status).toBe('returned');
    expect(evaluates('len(range(10 ** 9))')).toEqual(intValue(10 ** 9));
  });

  it('binds the module name for import math, so math.sqrt(16) is 4.0', () => {
    expect(runAccepted('import math\n\ndef main():\n    return math.sqrt(16)\n')).toEqual({
      status: 'returned',
      value: floatValue(4),
    });
  });

  it('runs import random from S2-5 on, so the module no longer faults here', () => {
    expect(runAccepted('import random\n\ndef main():\n    return None\n')).toMatchObject({
      status: 'returned',
    });
  });

  it('runs the pybot helper library at run time via explicit imports', () => {
    expect(
      runAccepted('from pybot.helpers import sort_by\n\ndef main():\n    return None\n').status
    ).toBe('returned');
  });
});

describe('charter S2-5: random returns exactly CPython numbers', () => {
  it('returns the CPython value of random.randint(1, 1) for the run state', () => {
    expect(
      runAccepted('import random\n\ndef main():\n    return random.randint(1, 1)\n')
    ).toMatchObject({
      status: 'returned',
      value: { type: 'int', value: 1 },
    });
  });
});

describe('charter S2-6: hostile programs fault cleanly', () => {
  it('stops an endless loop with BudgetExceeded instead of hanging the page', () => {
    expect(raisedBy('def main():\n    while True:\n        pass\n    return None\n').kind).toBe(
      'BudgetExceeded'
    );
  });

  it('keeps the first fault of a script, so later statements never run', () => {
    const fault = raisedBy('def main():\n    first = 1 / 0\n    return first + 1 / 0\n');
    expect(fault).toMatchObject({ kind: 'ZeroDivisionError', line: 2 });
  });
});
