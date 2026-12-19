import { describe, expect, it } from 'vitest';
import { evaluates, faultOf } from '../../../tests/pybot/support/runAssert';
import { floatValue, intValue, listValue, strValue, tupleValue, type Value } from './values';

/**
 * Charter S2-4, enumerate, zip and reversed (L1, L2, L5, L6; LANGUAGE.md section 5). Each returns a one-time iterator
 * whose items are read in order; Check keeps an iterator from being held in a name, so these tests read it inside
 * list(...).
 * Behaviours: enumerate pairs each item with its index from start; zip stops at the shortest input and gives no pair
 * for zip(); reversed walks a list, tuple, str, range or dict backwards.
 * Hostile: a float start (TypeError), enumerate with no argument (TypeError), reversed of an int (TypeError), reversed
 * with two arguments (TypeError).
 * Oracle: CPython 3.12 items and error messages.
 */

const pair = (index: number, item: Value) => tupleValue([intValue(index), item]);

describe('enumerate pairs each item with its index', () => {
  it('counts from 0 by default', () => {
    expect(evaluates("list(enumerate(['a', 'b']))")).toEqual(
      listValue([pair(0, strValue('a')), pair(1, strValue('b'))])
    );
  });

  it('counts from the start argument', () => {
    expect(evaluates("list(enumerate('ab', 5))")).toEqual(
      listValue([pair(5, strValue('a')), pair(6, strValue('b'))])
    );
  });

  it('refuses a float start as CPython does', () => {
    expect(faultOf('list(enumerate([1], 1.5))')).toMatchObject({
      kind: 'TypeError',
      message: "'float' object cannot be interpreted as an integer",
    });
  });

  it('refuses a call with no iterable', () => {
    expect(faultOf('list(enumerate())')).toMatchObject({
      kind: 'TypeError',
      message: "enumerate() missing required argument 'iterable' (pos 1)",
    });
  });
});

describe('zip stops at the shortest iterable', () => {
  it('gives tuples of the items at each position', () => {
    expect(evaluates("list(zip([1, 2, 3], 'ab'))")).toEqual(
      listValue([
        tupleValue([intValue(1), strValue('a')]),
        tupleValue([intValue(2), strValue('b')]),
      ])
    );
  });

  it('gives nothing when called with no iterables', () => {
    expect(evaluates('list(zip())')).toEqual(listValue([]));
  });
});

describe('reversed walks a sequence backwards', () => {
  it('reverses a list and a range', () => {
    expect(evaluates('list(reversed([1, 2, 3]))')).toEqual(
      listValue([intValue(3), intValue(2), intValue(1)])
    );
    expect(evaluates('list(reversed(range(3)))')).toEqual(
      listValue([intValue(2), intValue(1), intValue(0)])
    );
  });

  it('refuses an int, which is not reversible', () => {
    expect(faultOf('list(reversed(5))')).toMatchObject({
      kind: 'TypeError',
      message: "'int' object is not reversible",
    });
  });

  it('refuses a call with two arguments', () => {
    expect(faultOf('list(reversed([1], [2]))').kind).toBe('TypeError');
  });
});

describe('floats are not used as indexes here', () => {
  it('keeps a float item as a float', () => {
    expect(evaluates('list(zip([1.5], [2]))')).toEqual(
      listValue([tupleValue([floatValue(1.5), intValue(2)])])
    );
  });
});
