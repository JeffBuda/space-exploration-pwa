import { describe, expect, it } from 'vitest';
import { evaluates, faultOf, raisedBy } from '../../../tests/pybot/support/runAssert';
import { intValue, strValue } from './values';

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
  it('pins indexing as not yet run, so an out-of-range index is not yet an IndexError', () => {
    expect(raisedBy('def main():\n    return [1][0]\n').kind).toBe('NotYetSupported');
  });

  it('pins list methods as not yet run', () => {
    expect(raisedBy('def main():\n    return [1].append(2)\n').kind).toBe('NotYetSupported');
  });

  it('pins the text of a list as not yet run, so str([1]) is not guessed', () => {
    expect(raisedBy('def main():\n    return str([1])\n').kind).toBe('NotYetSupported');
  });

  it('pins string repetition as not yet run, so a huge repeat cannot be allocated', () => {
    expect(raisedBy('def main():\n    return "x" * 1000000000\n').kind).toBe('NotYetSupported');
  });

  it('pins membership with in as not yet run', () => {
    expect(raisedBy('def main():\n    return 1 in [1]\n').kind).toBe('NotYetSupported');
  });
});

describe('charter S2-4: builtins, math and the import whitelist', () => {
  it('pins print as not yet a builtin, because a print before a fault must survive the fault', () => {
    expect(raisedBy('def main():\n    print(1)\n')).toMatchObject({
      kind: 'NameError',
      message: "name 'print' is not defined",
    });
  });

  it('pins range as not yet a builtin', () => {
    expect(raisedBy('def main():\n    return range(3)\n').kind).toBe('NameError');
  });

  it('pins import math as not yet run', () => {
    expect(raisedBy('import math\n\ndef main():\n    return None\n').kind).toBe('NotYetSupported');
  });
});

describe('charter S2-5: random returns exactly CPython numbers', () => {
  it('pins import random as not yet run', () => {
    expect(raisedBy('import random\n\ndef main():\n    return None\n').kind).toBe(
      'NotYetSupported'
    );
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
