import { describe, expect, it } from 'vitest';
import { cosPermille, sinPermille } from './trig';

describe('trig', () => {
  it.for([
    [0, 0, 1000],
    [30, 500, 866],
    [90, 1000, 0],
    [180, 0, -1000],
    [270, -1000, 0],
  ])('%j degrees', ([degrees, sin, cos]) => {
    expect(Math.abs(sinPermille(degrees) - sin)).toBeLessThanOrEqual(3);
    expect(Math.abs(cosPermille(degrees) - cos)).toBeLessThanOrEqual(3);
  });

  it('stays within 3 permille of the true sine everywhere', () => {
    for (let degrees = 0; degrees < 360; degrees += 1) {
      const exact = Math.sin((degrees * Math.PI) / 180) * 1000;
      expect(Math.abs(sinPermille(degrees) - exact)).toBeLessThanOrEqual(3);
    }
  });

  it('wraps negative and large angles, and rounds fractions', () => {
    expect(sinPermille(-90)).toBe(sinPermille(270));
    expect(sinPermille(450)).toBe(sinPermille(90));
    expect(sinPermille(29.6)).toBe(sinPermille(30));
  });

  it('returns whole numbers only', () => {
    for (let degrees = 0; degrees < 360; degrees += 1) {
      expect(Number.isInteger(sinPermille(degrees))).toBe(true);
    }
  });
});
