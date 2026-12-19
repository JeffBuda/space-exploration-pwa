import { describe, expect, it } from 'vitest';
import { evaluates, faultOf } from '../../../tests/pybot/support/runAssert';
import { boolValue, floatValue, intValue, listValue, strValue, tupleValue } from './values';

/**
 * Charter S2-4, reductions and abs (L1, L2, L5, L6; LANGUAGE.md section 5). The builtins that pick or test items.
 * Behaviours: abs keeps int and float apart and reads a bool as an int; min and max compare with < and >, keep the first
 * of equal items, and take either one iterable or several arguments; any and all test truthiness, with any([]) False and
 * all([]) True.
 * Hostile: no argument, min of an empty list (ValueError), a non-iterable argument, and a mix that cannot be ordered.
 * Oracle: CPython 3.12 semantics for each call, as the golden corpus min_max_any_all records them.
 */

describe('abs keeps int and float apart', () => {
  it('gives an int for an int or a bool, and a float for a float', () => {
    expect(evaluates('abs(-7)')).toEqual(intValue(7));
    expect(evaluates('abs(True)')).toEqual(intValue(1));
    expect(evaluates('abs(-2.5)')).toEqual(floatValue(2.5));
    expect(evaluates('abs(-0.0)')).toEqual(floatValue(0));
  });

  it('refuses a text argument as CPython does', () => {
    expect(faultOf("abs('x')")).toMatchObject({
      kind: 'TypeError',
      message: "bad operand type for abs(): 'str'",
    });
  });
});

describe('min and max pick by < and >, keeping the first of equal items', () => {
  it('takes several arguments, or one iterable', () => {
    expect(evaluates('min(3, 1.0, 2)')).toEqual(floatValue(1));
    expect(evaluates('max([1, 9, 3])')).toEqual(intValue(9));
    expect(evaluates('max("pear", "apple")')).toEqual(strValue('pear'));
  });

  it('orders lists item by item', () => {
    expect(evaluates('max([2, 9], [2, 10])')).toEqual(listValue([intValue(2), intValue(10)]));
  });

  it('keeps the earlier of two equal items', () => {
    expect(evaluates('min(1, 1.0)')).toEqual(intValue(1));
    expect(evaluates('max(1.0, 1)')).toEqual(floatValue(1));
  });

  it('raises ValueError for an empty iterable and TypeError for no argument', () => {
    expect(faultOf('min([])')).toMatchObject({
      kind: 'ValueError',
      message: 'min() iterable argument is empty',
    });
    expect(faultOf('max()').kind).toBe('TypeError');
  });

  it('raises TypeError for values that cannot be ordered against each other', () => {
    expect(faultOf("min(1, 'a')").kind).toBe('TypeError');
  });
});

describe('any and all test truthiness', () => {
  it('gives any of falsy items False and of an empty iterable False', () => {
    expect(evaluates('any([0, "", None])')).toEqual(boolValue(false));
    expect(evaluates('any([])')).toEqual(boolValue(false));
  });

  it('gives all of an empty iterable True and of truthy items True', () => {
    expect(evaluates('all([])')).toEqual(boolValue(true));
    expect(evaluates('all([1, "x"])')).toEqual(boolValue(true));
  });

  it('reads a dict through its keys and a str through its characters', () => {
    expect(evaluates('any({0: 1, 2: 3})')).toEqual(boolValue(true));
    expect(evaluates('all("ab")')).toEqual(boolValue(true));
  });

  it('refuses a non-iterable argument with TypeError', () => {
    expect(faultOf('any(5)')).toMatchObject({
      kind: 'TypeError',
      message: "'int' object is not iterable",
    });
  });

  it('keeps tuples and lists apart, so any of a tuple is still a tuple question', () => {
    expect(evaluates('any((0, 0, 1))')).toEqual(boolValue(true));
    expect(tupleValue([intValue(1)]).type).toBe('tuple');
  });
});
