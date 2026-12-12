import { describe, expect, it } from 'vitest';
import { snapToStep } from './snapToStep';

describe('snapToStep', () => {
  it('rounds to the nearest step above min without float residue', () => {
    expect(snapToStep(2.34, 1, 7, 0.1)).toBe(2.3);
    expect(snapToStep(2.36, 1, 7, 0.1)).toBe(2.4);
    expect(snapToStep(513, 200, 1300, 25)).toBe(525);
    expect(snapToStep(0.1 + 0.2, 0, 1, 0.1)).toBe(0.3);
  });

  it('clamps to the range', () => {
    expect(snapToStep(-3, 1, 7, 0.1)).toBe(1);
    expect(snapToStep(99, 1, 7, 0.1)).toBe(7);
  });

  it('keeps max reachable when the range is not a whole number of steps', () => {
    expect(snapToStep(10, 0, 10, 3)).toBe(9);
  });

  it('falls back to min for a non-finite value', () => {
    expect(snapToStep(Number.NaN, 1, 7, 0.1)).toBe(1);
    expect(snapToStep(Number.POSITIVE_INFINITY, 1, 7, 0.1)).toBe(1);
  });
});
