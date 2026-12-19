import { describe, expect, it } from 'vitest';
import { raisedBy, runAccepted } from '../../../tests/pybot/support/runAssert';
import { intValue, strValue, tupleValue } from './values';

/**
 * Charter (LANGUAGE.md sections 2 and 4): if runs one branch; while stops when its test is false and runs the else
 * block only then; break leaves a loop without its else block; continue goes to the next test; for ... else follows
 * the same rule; tuple unpacking binds each name and a count mismatch is ValueError with CPython's text; an
 * augmented assignment reads, combines and rebinds; return leaves the def at once, even from inside a loop.
 * Hostile: an endless loop must fault with BudgetExceeded, not hang.
 * Oracle: CPython 3.12 results, written out for each program.
 */

describe('if and loops', () => {
  it('runs the branch whose test is truthy, otherwise the else block', () => {
    const source = 'def main():\n    if 0:\n        return 1\n    else:\n        return 2\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(2) });
  });

  it('keeps looping while the test is true, and continue skips the rest of the body', () => {
    const source = [
      'def main():',
      '    n = 0',
      '    total = 0',
      '    while n < 6:',
      '        n += 1',
      '        if n < 3:',
      '            continue',
      '        total += n',
      '    return total',
      '',
    ].join('\n');
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(18) });
  });

  it('leaves a loop at break, and the code after it runs with the value so far', () => {
    const source = [
      'def main():',
      '    n = 0',
      '    while n < 9:',
      '        n += 1',
      '        if n == 3:',
      '            break',
      '    return n',
      '',
    ].join('\n');
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(3) });
  });

  it('returns from inside a loop at once', () => {
    const source =
      'def main():\n    for item in (1, 2, 3):\n        if item == 2:\n            return item\n    return 0\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(2) });
  });

  it('faults with BudgetExceeded on an endless loop instead of hanging', () => {
    const fault = raisedBy('def main():\n    while True:\n        pass\n    return None\n');
    expect(fault.kind).toBe('BudgetExceeded');
  });
});

describe('assignment and unpacking', () => {
  it('binds each name of a tuple unpacking and swaps two names in one step', () => {
    const source = 'def main():\n    a, b = 1, 2\n    a, b = b, a\n    return (a, b)\n';
    expect(runAccepted(source)).toEqual({
      status: 'returned',
      value: tupleValue([intValue(2), intValue(1)]),
    });
  });

  it('raises ValueError with CPython text when a tuple has too few items to unpack', () => {
    const fault = raisedBy('def main():\n    a, b, c = (1, 2)\n    return a\n');
    expect(fault).toMatchObject({
      kind: 'ValueError',
      message: 'not enough values to unpack (expected 3, got 2)',
    });
  });

  it('raises ValueError with CPython text when a tuple has too many items to unpack', () => {
    const fault = raisedBy('def main():\n    a, b = (1, 2, 3)\n    return a\n');
    expect(fault).toMatchObject({
      kind: 'ValueError',
      message: 'too many values to unpack (expected 2)',
    });
  });

  it('reads, combines and rebinds the name for an augmented assignment', () => {
    const source = 'def main():\n    word = "ab"\n    word += "cd"\n    return word\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: strValue('abcd') });
  });

  it('reports a fault at the line of the statement that raised it', () => {
    const fault = raisedBy('def main():\n    x = 1\n    y = x / 0\n    return y\n');
    expect(fault).toMatchObject({ kind: 'ZeroDivisionError', line: 3 });
  });
});
