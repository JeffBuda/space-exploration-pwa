import { describe, expect, it } from 'vitest';
import { periodicPosition, rowNeighbours } from './periodicPosition';

describe('periodicPosition', () => {
  it.each([
    [1, 1, 1],
    [2, 1, 18],
    [3, 2, 1],
    [4, 2, 2],
    [5, 2, 13],
    [10, 2, 18],
    [11, 3, 1],
    [13, 3, 13],
    [18, 3, 18],
    [19, 4, 1],
    [26, 4, 8],
    [36, 4, 18],
    [37, 5, 1],
    [54, 5, 18],
    [55, 6, 1],
    [56, 6, 2],
    [72, 6, 4],
    [79, 6, 11],
    [86, 6, 18],
    [87, 7, 1],
    [88, 7, 2],
    [104, 7, 4],
    [118, 7, 18],
  ])('places Z=%i in period %i, group %i', (z, period, group) => {
    expect(periodicPosition(z)).toEqual({ period, group });
  });

  it.each([57, 71, 89, 103])('puts Z=%i in the f-block (no group)', (z) => {
    expect(periodicPosition(z).group).toBeNull();
  });
});

describe('rowNeighbours', () => {
  it('returns the two elements on each side in the same period', () => {
    expect(rowNeighbours(26).map((e) => e.symbol)).toEqual(['Cr', 'Mn', 'Fe', 'Co', 'Ni']);
  });

  it('never crosses a period boundary', () => {
    expect(rowNeighbours(1).map((e) => e.symbol)).toEqual(['H', 'He']);
    expect(rowNeighbours(3).map((e) => e.symbol)).toEqual(['Li', 'Be', 'B']);
  });
});
