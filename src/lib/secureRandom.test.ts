import { describe, expect, it } from 'vitest';
import { secureRandomUnit } from './secureRandom';

describe('secureRandomUnit', () => {
  it('returns numbers in [0, 1)', () => {
    for (let i = 0; i < 500; i += 1) {
      const value = secureRandomUnit();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('is not a fixed value', () => {
    const values = new Set(Array.from({ length: 20 }, () => secureRandomUnit()));
    expect(values.size).toBeGreaterThan(1);
  });
});
