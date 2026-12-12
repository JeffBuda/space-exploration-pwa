import { describe, expect, it } from 'vitest';
import { add, cross, distanceSquared, dot, lengthSquared, scale, sub } from './vec';

const a = { x: 3, y: 4 };
const b = { x: -1, y: 2 };

describe('vec', () => {
  it('adds, subtracts and scales into new vectors', () => {
    expect(add(a, b)).toEqual({ x: 2, y: 6 });
    expect(sub(a, b)).toEqual({ x: 4, y: 2 });
    expect(scale(a, -2)).toEqual({ x: -6, y: -8 });
    expect(a).toEqual({ x: 3, y: 4 });
  });

  it('computes dot, cross and squared lengths without a root', () => {
    expect(dot(a, b)).toBe(5);
    expect(cross(a, b)).toBe(10);
    expect(cross(b, a)).toBe(-10);
    expect(lengthSquared(a)).toBe(25);
    expect(distanceSquared(a, b)).toBe(20);
  });
});
