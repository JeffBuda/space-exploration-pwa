import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { drawBelow, drawBetween, nextDraw, rngSeed } from './rng32';

const firstValues = (seed: number, count: number): readonly number[] =>
  Array.from({ length: count }).reduce<{ state: number; values: readonly number[] }>(
    (acc) => {
      const draw = nextDraw(acc.state);
      return { state: draw.state, values: [...acc.values, draw.value] };
    },
    { state: rngSeed(seed), values: [] }
  ).values;

describe('rng32', () => {
  it('matches the reference mulberry32 stream', () => {
    expect(firstValues(1, 3)).toEqual([2693262067, 11749833, 2265367787]);
    expect(firstValues(0, 2)).toEqual([1144304738, 1416247]);
    expect(firstValues(4294967295, 1)).toEqual([3850105811]);
  });

  it('treats a negative or fractional seed as its unsigned 32-bit value', () => {
    expect(rngSeed(-1)).toBe(4294967295);
    expect(firstValues(-1, 1)).toEqual(firstValues(4294967295, 1));
  });

  it('is a pure function of its state', () => {
    expect(nextDraw(123)).toEqual(nextDraw(123));
  });

  it('draws below a bound and between two bounds, inclusive', () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: 1, max: 1000 }), (seed, bound) => {
        const { value } = drawBelow(rngSeed(seed), bound);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(bound);
        const between = drawBetween(rngSeed(seed), -5, 5).value;
        expect(between).toBeGreaterThanOrEqual(-5);
        expect(between).toBeLessThanOrEqual(5);
      })
    );
  });

  it('reaches both ends of a small range', () => {
    const seen = new Set(
      Array.from({ length: 200 }, (_, seed) => drawBetween(rngSeed(seed), 1, 3).value)
    );
    expect(seen).toEqual(new Set([1, 2, 3]));
  });
});
