import { describe, expect, it } from 'vitest';
import {
  aabbOverlap,
  circleHitsAabb,
  circleOverlap,
  pointInAabb,
  segmentsIntersect,
} from './collide';

const box = { x: 0, y: 0, width: 10, height: 10 };

describe('aabbOverlap', () => {
  it('is true for shared area, false for apart or touching edges', () => {
    expect(aabbOverlap(box, { x: 5, y: 5, width: 10, height: 10 })).toBe(true);
    expect(aabbOverlap(box, { x: 10, y: 0, width: 5, height: 5 })).toBe(false);
    expect(aabbOverlap(box, { x: 0, y: 10, width: 5, height: 5 })).toBe(false);
    expect(aabbOverlap(box, { x: 20, y: 20, width: 1, height: 1 })).toBe(false);
  });
});

describe('pointInAabb', () => {
  it('includes the low edges and excludes the high edges', () => {
    expect(pointInAabb({ x: 0, y: 0 }, box)).toBe(true);
    expect(pointInAabb({ x: 9, y: 9 }, box)).toBe(true);
    expect(pointInAabb({ x: 10, y: 5 }, box)).toBe(false);
    expect(pointInAabb({ x: 5, y: 10 }, box)).toBe(false);
    expect(pointInAabb({ x: -1, y: 5 }, box)).toBe(false);
    expect(pointInAabb({ x: 5, y: -1 }, box)).toBe(false);
  });
});

describe('circles', () => {
  const c = (x: number, y: number, radius: number) => ({ center: { x, y }, radius });

  it('overlap when closer than the sum of radii, not when touching', () => {
    expect(circleOverlap(c(0, 0, 5), c(7, 0, 3))).toBe(true);
    expect(circleOverlap(c(0, 0, 5), c(8, 0, 3))).toBe(false);
    expect(circleOverlap(c(0, 0, 5), c(30, 0, 3))).toBe(false);
  });

  it('hit a box by its face, its corner, or from inside', () => {
    expect(circleHitsAabb(c(12, 5, 3), box)).toBe(true);
    expect(circleHitsAabb(c(13, 5, 3), box)).toBe(false);
    expect(circleHitsAabb(c(12, 12, 2), box)).toBe(false);
    expect(circleHitsAabb(c(12, 12, 3), box)).toBe(true);
    expect(circleHitsAabb(c(5, 5, 1), box)).toBe(true);
  });
});

describe('segmentsIntersect', () => {
  const p = (x: number, y: number) => ({ x, y });

  it('is true for a proper crossing', () => {
    expect(segmentsIntersect(p(0, 0), p(10, 10), p(0, 10), p(10, 0))).toBe(true);
  });

  it('is false for segments that miss, including collinear ones apart', () => {
    expect(segmentsIntersect(p(0, 0), p(4, 0), p(0, 2), p(4, 2))).toBe(false);
    expect(segmentsIntersect(p(0, 0), p(4, 0), p(5, 0), p(9, 0))).toBe(false);
    expect(segmentsIntersect(p(0, 0), p(4, 4), p(5, 0), p(9, 2))).toBe(false);
  });

  it('counts a shared endpoint, a T touch and collinear overlap', () => {
    expect(segmentsIntersect(p(0, 0), p(4, 4), p(4, 4), p(8, 0))).toBe(true);
    expect(segmentsIntersect(p(0, 0), p(10, 0), p(5, 0), p(5, 7))).toBe(true);
    expect(segmentsIntersect(p(0, 0), p(10, 0), p(5, 7), p(5, 0))).toBe(true);
    expect(segmentsIntersect(p(5, 0), p(5, 7), p(0, 0), p(10, 0))).toBe(true);
    expect(segmentsIntersect(p(5, 7), p(5, 0), p(0, 0), p(10, 0))).toBe(true);
    expect(segmentsIntersect(p(0, 0), p(6, 0), p(4, 0), p(9, 0))).toBe(true);
  });
});
