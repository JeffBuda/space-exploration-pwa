import { describe, expect, it } from 'vitest';
import { evaluates, faultOf } from '../../../tests/pybot/support/runAssert';
import { floatValue, intValue, listValue } from './values';

/**
 * Charter S2-4, sum (L1, L2, L5, L6; LANGUAGE.md section 5). sum adds in three phases as CPython 3.12 does: exact ints
 * while every item is an int, then floats with Neumaier's compensation, then plain + for anything else.
 * Behaviours: an int total stays an int; a float item turns the total into a float; the compensation makes 0.1+0.2+0.3
 * come out as 0.6; an empty iterable gives the start unchanged.
 * Hostile: a str start (TypeError), a list or tuple start with items (NotYetSupported), an int total that leaves the
 * safe-integer range (OverflowError), a float with a str item (TypeError from +).
 * Oracle: CPython 3.12 results for the same calls, as the golden corpus sum_float_compensation records them.
 */

describe('sum keeps ints exact and turns into a float when a float arrives', () => {
  it('adds ints as an int, bools included', () => {
    expect(evaluates('sum([1, 2, 3])')).toEqual(intValue(6));
    expect(evaluates('sum([True, True])')).toEqual(intValue(2));
  });

  it('gives a float once any item is a float', () => {
    expect(evaluates('sum([0.5, 1])')).toEqual(floatValue(1.5));
    expect(evaluates('sum([1, 2.5])')).toEqual(floatValue(3.5));
  });

  it('compensates the rounding, so 0.1 + 0.2 + 0.3 is 0.6 as in CPython', () => {
    expect(evaluates('sum([0.1, 0.2, 0.3])')).toEqual(floatValue(0.6));
  });

  it('keeps the small part that a large term would swallow', () => {
    expect(evaluates('sum([1e100, 1.0, -1e100])')).toEqual(floatValue(1));
  });
});

describe('sum of nothing and the start value', () => {
  it('gives 0 for an empty iterable and the start when it has one', () => {
    expect(evaluates('sum([])')).toEqual(intValue(0));
    expect(evaluates('sum([], 5)')).toEqual(intValue(5));
  });

  it('adds onto a float start', () => {
    expect(evaluates('sum([1, 2], 0.5)')).toEqual(floatValue(3.5));
  });

  it('returns a list start unchanged when there are no items', () => {
    expect(evaluates('sum([], [1])')).toEqual(listValue([intValue(1)]));
  });
});

describe('sum refuses what CPython refuses or PyBot does not yet run', () => {
  it('refuses a str start with the CPython join hint', () => {
    expect(faultOf("sum(['a'], '')")).toMatchObject({
      kind: 'TypeError',
      message: "sum() can't sum strings [use ''.join(seq) instead]",
    });
  });

  it('refuses a list start with items as not yet supported', () => {
    expect(faultOf('sum([[1]], [])')).toMatchObject({ kind: 'NotYetSupported' });
  });

  it('raises OverflowError when an int total would leave the safe-integer range', () => {
    expect(faultOf('sum([2**52, 2**52])').kind).toBe('OverflowError');
  });

  it('raises TypeError when a float total meets a str item', () => {
    expect(faultOf("sum([1.5, 'x'])").kind).toBe('TypeError');
  });

  it('sends an int total with a str item through +, which refuses it', () => {
    expect(faultOf("sum([1, 'x'])").kind).toBe('TypeError');
  });
});
