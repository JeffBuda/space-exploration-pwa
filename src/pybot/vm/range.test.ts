import { describe, expect, it } from 'vitest';
import { evaluates, faultOf, raisedBy, runAccepted } from '../../../tests/pybot/support/runAssert';
import { boolValue, intValue, listValue, strValue } from './values';

/**
 * Charter S2-4, range (L1, L2, L5, L6; LANGUAGE.md sections 5 and 8). range(...) is a value that builds no list.
 * Behaviours: one, two and three arguments give the items Python gives; len, indexing from either end, membership and
 * repr match CPython; reversed reads a range backwards; a for loop counts through a range one item at a time, so a loop
 * that breaks early over range(10**9) runs within the budget.
 * Non-behaviours: a range is not a collection, so it takes no allocation and is not refused by the item cap.
 * Hostile: step 0 (ValueError), a float argument (TypeError), an index past either end (IndexError), a list of more than
 * 10,000 items from a range (MemoryLimit), a loop over range(10**9) with no break (BudgetExceeded).
 * Oracle: CPython 3.12 values, as printed by the golden corpus range_forms and range_lazy_loop, and the rules above.
 */

const ints = (...values: readonly number[]) => listValue(values.map((value) => intValue(value)));

describe('range makes the items CPython makes', () => {
  it.each([
    ['range(3)', [0, 1, 2]],
    ['range(2, 9, 3)', [2, 5, 8]],
    ['range(5, 0, -2)', [5, 3, 1]],
    ['range(0)', []],
    ['range(4, 4)', []],
  ])('gives the items of %s', (expression, items) => {
    expect(evaluates(`list(${expression})`)).toEqual(ints(...items));
  });
});

describe('a range answers len, indexing and membership as Python does', () => {
  it('counts the items, and a range that runs the wrong way is empty', () => {
    expect(evaluates('len(range(2, 9, 3))')).toEqual(intValue(3));
    expect(evaluates('len(range(5, 0))')).toEqual(intValue(0));
    expect(evaluates('len(range(0, 10, -1))')).toEqual(intValue(0));
  });

  it('indexes from the front and from the end', () => {
    expect(evaluates('range(10, 0, -3)[1]')).toEqual(intValue(7));
    expect(evaluates('range(10, 0, -3)[-1]')).toEqual(intValue(1));
  });

  it('raises IndexError for a position past either end', () => {
    expect(faultOf('range(3)[3]')).toMatchObject({
      kind: 'IndexError',
      message: 'range object index out of range',
    });
    expect(faultOf('range(3)[-4]').kind).toBe('IndexError');
  });

  it('finds an int in its progression, and a whole float equal to one of them', () => {
    expect(evaluates('4 in range(0, 10, 2)')).toEqual(boolValue(true));
    expect(evaluates('5 in range(0, 10, 2)')).toEqual(boolValue(false));
    expect(evaluates('10 in range(0, 10, 2)')).toEqual(boolValue(false));
    expect(evaluates('2.0 in range(3)')).toEqual(boolValue(true));
    expect(evaluates('2.5 in range(3)')).toEqual(boolValue(false));
    expect(evaluates("'2' in range(3)")).toEqual(boolValue(false));
  });

  it('prints as range(start, stop), with the step only when it is not 1', () => {
    expect(evaluates('str(range(3))')).toEqual(strValue('range(0, 3)'));
    expect(evaluates('str(range(0, 10, 2))')).toEqual(strValue('range(0, 10, 2)'));
  });

  it('is truthy only when it has items', () => {
    expect(evaluates('bool(range(0))')).toEqual(boolValue(false));
    expect(evaluates('bool(range(1))')).toEqual(boolValue(true));
  });

  it('equals another range with the same items, and never a list', () => {
    expect(evaluates('range(0, 3) == range(0, 3, 1)')).toEqual(boolValue(true));
    expect(evaluates('range(0, 0) == range(5, 5)')).toEqual(boolValue(true));
    expect(evaluates('range(0, 3) == [0, 1, 2]')).toEqual(boolValue(false));
  });
});

describe('a range reads in reverse and in a loop', () => {
  it('reverses through reversed, which is one-time (Check keeps it where it is used)', () => {
    expect(evaluates('list(reversed(range(3)))')).toEqual(ints(2, 1, 0));
  });

  it('stops a for loop with break, having read only the items it reached', () => {
    const source =
      'def main():\n    found = None\n    for i in range(10 ** 9):\n        if i * i > 50:\n            found = i\n            break\n    return found\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(8) });
  });

  it('runs out of budget on a loop over range(10**9) that never breaks', () => {
    const source = 'def main():\n    for i in range(10 ** 9):\n        pass\n    return None\n';
    expect(raisedBy(source).kind).toBe('BudgetExceeded');
  });
});

describe('a range is refused where it would need a list too long to build', () => {
  it('rejects a list built from more than 10,000 items', () => {
    expect(faultOf('list(range(10001))').kind).toBe('MemoryLimit');
  });

  it('builds a list of exactly 10,000 items', () => {
    expect(evaluates('len(list(range(10000)))')).toEqual(intValue(10000));
  });
});

describe('range arguments are checked as CPython checks them', () => {
  it('refuses a float argument with TypeError', () => {
    expect(faultOf('range(1.5)')).toMatchObject({
      kind: 'TypeError',
      message: "'float' object cannot be interpreted as an integer",
    });
  });

  it('refuses a step of 0 with ValueError', () => {
    expect(faultOf('range(1, 2, 0)')).toMatchObject({
      kind: 'ValueError',
      message: 'range() arg 3 must not be zero',
    });
  });

  it('refuses no argument and more than three arguments with TypeError', () => {
    expect(faultOf('range()').kind).toBe('TypeError');
    expect(faultOf('range(1, 2, 3, 4)').kind).toBe('TypeError');
  });
});
