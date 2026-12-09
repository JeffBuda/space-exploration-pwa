import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isqrt, mulDiv, roundDiv } from './fixed';

describe('roundDiv', () => {
  it.for([
    [7, 2, 4],
    [-7, 2, -3],
    [10, 3, 3],
    [-10, 3, -3],
    [0, 5, 0],
  ])('%j', ([numerator, denominator, expected]) => {
    expect(roundDiv(numerator, denominator)).toBe(expected);
  });

  it('never returns negative zero', () => {
    expect(Object.is(roundDiv(-1, 3), 0)).toBe(true);
  });
});

describe('mulDiv', () => {
  it('multiplies before it divides', () => {
    expect(mulDiv(7, 11, 300)).toBe(roundDiv(77, 300));
    expect(mulDiv(1000, 3, 7)).toBe(429);
  });
});

describe('isqrt', () => {
  it('is zero below one', () => {
    expect([isqrt(0), isqrt(-5), isqrt(0.5)]).toEqual([0, 0, 0]);
  });

  it('is exact at perfect squares and just around them', () => {
    expect([isqrt(1), isqrt(3), isqrt(4), isqrt(15), isqrt(16), isqrt(17)]).toEqual([
      1, 1, 2, 3, 4, 4,
    ]);
  });

  it('is the integer floor of the root for any safe integer', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 52 }), (n) => {
        const r = isqrt(n);
        expect(r * r).toBeLessThanOrEqual(n);
        expect((r + 1) * (r + 1)).toBeGreaterThan(n);
      })
    );
  });
});
