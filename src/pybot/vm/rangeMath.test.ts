import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { rangeHolds, rangeItemAt, rangeLength, rangeText } from './rangeMath';

/**
 * Charter S2-4, range arithmetic (L3, TESTING.md): for any start, stop and non-zero step drawn from a small window, the
 * length, the item at each position and the membership test agree with a plain array built the way Python builds the
 * range. Invariants: the length is never negative; the last item is before stop; rangeHolds agrees with the array.
 * Oracle: the JavaScript array model, with seed and run count fixed so a failure repeats.
 */

const SEED = 20261219;
const options = { seed: SEED, numRuns: 300 };

const window = fc.integer({ min: -12, max: 12 });
const step = fc.oneof(fc.integer({ min: 1, max: 5 }), fc.integer({ min: -5, max: -1 }));

const modelOf = (start: number, stop: number, stride: number): number[] => {
  const items: number[] = [];
  for (let value = start; stride > 0 ? value < stop : value > stop; value += stride) {
    items.push(value);
  }
  return items;
};

describe('range length and items (charter: CPython model)', () => {
  it('counts the items and reads each one at its position', () => {
    fc.assert(
      fc.property(window, window, step, (start, stop, stride) => {
        const model = modelOf(start, stop, stride);
        const range = { start, stop, step: stride };
        expect(rangeLength(range)).toBe(model.length);
        model.forEach((item, index) => expect(rangeItemAt(range, index)).toBe(item));
      }),
      options
    );
  });

  it('holds exactly the values of its progression', () => {
    fc.assert(
      fc.property(window, window, step, window, (start, stop, stride, probe) => {
        const range = { start, stop, step: stride };
        expect(rangeHolds(range, probe)).toBe(modelOf(start, stop, stride).includes(probe));
      }),
      options
    );
  });
});

describe('range text (charter: repr)', () => {
  it('omits a step of 1 and shows any other step', () => {
    expect(rangeText({ start: 0, stop: 3, step: 1 })).toBe('range(0, 3)');
    expect(rangeText({ start: 1, stop: 9, step: 4 })).toBe('range(1, 9, 4)');
  });

  it('measures a range past 2^53 exactly, without rounding it into the same length', () => {
    const big = 2 ** 53 - 1;
    expect(rangeLength({ start: -big, stop: big, step: 1 })).toBe(2 * big);
  });
});
