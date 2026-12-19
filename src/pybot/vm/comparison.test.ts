import { describe, expect, it } from 'vitest';
import type { Span } from '../ast/nodes';
import { equalityOf, equalOutcome, matchesAny, orderOf } from './comparison';
import { contains } from './membership';
import { floatValue, intValue, listValue, strValue, tupleValue, type Value } from './values';

/**
 * Charter (L1, PB-040): equality and order of collections match CPython, with one honest gap. CPython tests a
 * container's items for identity before equality, so a nan inside a list is equal to itself when it is the same object
 * and unequal otherwise. PyBot cannot see identity across separately computed values, so two distinct nans met inside a
 * collection are `unknown` and fault, while the same nan value and every other pair give CPython's answer.
 * Behaviours: nan == nan is False at the top; the same nan object inside a list is equal; a definite difference beats
 * an unknown pair; ordering is item by item at the first differing item.
 * Hostile: nan in the first and the last position, nan against a number, nan in a nested list.
 * Oracle: CPython 3.12 (`[nan] == [nan]` with one variable, and with two).
 */

const span: Span = { line: 1, col: 1, endLine: 1, endCol: 2 };
const nan = (): Value => floatValue(Number.NaN);

describe('equality with nan (charter: top level and nested)', () => {
  it('is false for nan against nan at the top, as in Python', () => {
    expect(equalityOf(nan(), nan(), 0)).toBe(false);
  });

  it('is true for the same nan object inside a list, as the identity shortcut gives in Python', () => {
    const same = nan();
    expect(equalityOf(listValue([same]), listValue([same]), 0)).toBe(true);
  });

  it('is unknown for two separate nans inside lists', () => {
    expect(equalityOf(listValue([nan()]), listValue([nan()]), 0)).toBe('unknown');
  });

  it('lets a definite difference win over an unknown pair, as one unequal item settles Python', () => {
    const left = listValue([nan(), intValue(1)]);
    const right = listValue([nan(), intValue(2)]);
    expect(equalityOf(left, right, 0)).toBe(false);
  });

  it('is false for a nan against a number inside a list', () => {
    expect(equalityOf(listValue([nan()]), listValue([floatValue(1)]), 0)).toBe(false);
  });

  it('faults at the operator instead of guessing for an unknown pair', () => {
    const answer = equalOutcome(listValue([nan()]), listValue([nan()]), span);
    expect(answer.ok).toBe(false);
  });

  it('faults when a nan could be the item a search is looking for', () => {
    expect(matchesAny(nan(), [nan()], span).ok).toBe(false);
    const found = matchesAny(nan(), [intValue(1)], span);
    expect(found).toEqual({ ok: true, value: false });
  });

  it('finds an item that equals the search item even when a nan comes first', () => {
    const found = matchesAny(intValue(1), [nan(), intValue(1)], span);
    expect(found).toEqual({ ok: true, value: true });
  });
});

describe('equality of unlike values (charter: same type only)', () => {
  it.each([
    [tupleValue([intValue(1)]), listValue([intValue(1)]), false],
    [strValue('1'), intValue(1), false],
    [intValue(1), floatValue(1), true],
    [listValue([]), tupleValue([]), false],
  ])('compares %j with %j as %s', (left, right, expected) => {
    expect(equalityOf(left, right, 0)).toBe(expected);
  });
});

describe('ordering (charter: first differing item)', () => {
  it.each([
    [listValue([intValue(1), intValue(2)]), listValue([intValue(1), intValue(3)]), -1],
    [listValue([intValue(1)]), listValue([intValue(1), intValue(0)]), -1],
    [tupleValue([intValue(2)]), tupleValue([intValue(1), intValue(9)]), 1],
    [listValue([]), listValue([]), 0],
    [strValue('😀'), strValue('￿'), 1],
  ])('orders %j against %j as %s', (left, right, sign) => {
    expect(orderOf(left, right, '<', span)).toEqual({ ok: true, value: sign });
  });

  it('is unordered for a nan against a number, which makes every ordering test false', () => {
    const order = orderOf(listValue([nan()]), listValue([intValue(1)]), '<', span);
    expect(order.ok && Number.isNaN(order.value)).toBe(true);
  });

  it('faults on a list against a tuple and names both types', () => {
    const order = orderOf(listValue([]), tupleValue([]), '<=', span);
    expect(order).toMatchObject({
      ok: false,
      error: {
        kind: 'TypeError',
        message: "'<=' not supported between instances of 'list' and 'tuple'",
      },
    });
  });
});

describe('membership (charter: in)', () => {
  it('searches a tuple by equality and a string by substring', () => {
    expect(contains(tupleValue([intValue(1)]), floatValue(1), span)).toEqual({
      ok: true,
      value: true,
    });
    expect(contains(strValue('abc'), strValue('bc'), span)).toEqual({ ok: true, value: true });
  });

  it('faults when the container is not a container', () => {
    expect(contains(intValue(1), intValue(1), span)).toMatchObject({ ok: false });
  });
});
