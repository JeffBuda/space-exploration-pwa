import { describe, expect, it } from 'vitest';
import { MIN_SHARE, moveBoundary, sharesOf } from './splitMath';

describe('sharesOf', () => {
  it('scales weights so they add up to one', () => {
    expect(sharesOf([2, 1, 1])).toEqual([0.5, 0.25, 0.25]);
  });

  it('falls back to equal shares when the weights are all zero', () => {
    expect(sharesOf([0, 0])).toEqual([0.5, 0.5]);
  });
});

describe('moveBoundary', () => {
  it('trades space between the two panes beside the boundary and leaves the rest alone', () => {
    const next = moveBoundary([0.5, 0.3, 0.2], 0, 0.1);
    expect(next[0]).toBeCloseTo(0.6);
    expect(next[1]).toBeCloseTo(0.2);
    expect(next[2]).toBe(0.2);
  });

  it('never shrinks a neighbour below the minimum share', () => {
    const left = moveBoundary([0.5, 0.5], 0, -1);
    expect(left[0]).toBeCloseTo(MIN_SHARE);
    const right = moveBoundary([0.5, 0.5], 0, 1);
    expect(right[1]).toBeCloseTo(MIN_SHARE);
  });

  it('keeps the total at one', () => {
    const next = moveBoundary([0.4, 0.35, 0.25], 1, 0.07);
    expect(next.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('ignores a boundary that does not exist', () => {
    expect(moveBoundary([1], 0, 0.1)).toEqual([1]);
  });
});
