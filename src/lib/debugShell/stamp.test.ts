import { describe, expect, it } from 'vitest';
import { isoStamp } from './stamp';

const TIMES = [
  0,
  951_782_400_000,
  1_709_164_800_000,
  1_800_000_000_000,
  4_102_444_799_000,
  -86_400_000,
  Date.UTC(2026, 11, 26, 17, 5, 9),
];

describe('isoStamp', () => {
  it.each(TIMES)('writes %i the way Date does, to the second', (ms) => {
    expect(isoStamp(ms)).toBe(`${new Date(ms).toISOString().slice(0, 19)}Z`);
  });
});
