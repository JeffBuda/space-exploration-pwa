import { describe, expect, it } from 'vitest';
import { formatEnergyNeeded, formatHudNumber } from './hudFormat';

describe('formatEnergyNeeded', () => {
  it.each([
    [6.976113333333341, '7'],
    [0, '0'],
    [-3, '0'],
    [1000.2, '1,001'],
    [5, '5'],
    [5.0000000000001, '5'],
  ])('shows a need of %s as %s', (raw, shown) => {
    expect(formatEnergyNeeded(raw)).toBe(shown);
  });
});

describe('formatHudNumber', () => {
  it('floors fractions and groups thousands, so credits never round up', () => {
    expect(formatHudNumber(12499.6)).toBe('12,499');
  });
});
