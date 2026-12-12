/** Overlap tests on integers; none takes a square root, so none can round differently. */
import { cross, distanceSquared, sub, type Vec } from './vec';

/** An axis-aligned box: `x` and `y` are its low corner, `width` and `height` its size. */
export interface Aabb {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Circle {
  readonly center: Vec;
  readonly radius: number;
}

/** True when the boxes share any area; boxes that only touch do not overlap. */
export function aabbOverlap(a: Aabb, b: Aabb): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** True when `point` is inside the box or on its low edges. */
export function pointInAabb(point: Vec, box: Aabb): boolean {
  return (
    point.x >= box.x &&
    point.x < box.x + box.width &&
    point.y >= box.y &&
    point.y < box.y + box.height
  );
}

/** True when the circles share any area; circles that only touch do not overlap. */
export function circleOverlap(a: Circle, b: Circle): boolean {
  const reach = a.radius + b.radius;
  return distanceSquared(a.center, b.center) < reach * reach;
}

/** True when the circle and the box share any area. */
export function circleHitsAabb(circle: Circle, box: Aabb): boolean {
  const nearest: Vec = {
    x: Math.min(Math.max(circle.center.x, box.x), box.x + box.width),
    y: Math.min(Math.max(circle.center.y, box.y), box.y + box.height),
  };
  return distanceSquared(circle.center, nearest) < circle.radius * circle.radius;
}

const sign = (value: number): number => Math.sign(value) + 0;

function onSegment(a: Vec, b: Vec, point: Vec): boolean {
  return (
    point.x >= Math.min(a.x, b.x) &&
    point.x <= Math.max(a.x, b.x) &&
    point.y >= Math.min(a.y, b.y) &&
    point.y <= Math.max(a.y, b.y)
  );
}

/** True when segment `a1`-`a2` and segment `b1`-`b2` share a point (touching counts). */
export function segmentsIntersect(a1: Vec, a2: Vec, b1: Vec, b2: Vec): boolean {
  const d1 = sign(cross(sub(a2, a1), sub(b1, a1)));
  const d2 = sign(cross(sub(a2, a1), sub(b2, a1)));
  const d3 = sign(cross(sub(b2, b1), sub(a1, b1)));
  const d4 = sign(cross(sub(b2, b1), sub(a2, b1)));
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  return (
    (d1 === 0 && onSegment(a1, a2, b1)) ||
    (d2 === 0 && onSegment(a1, a2, b2)) ||
    (d3 === 0 && onSegment(b1, b2, a1)) ||
    (d4 === 0 && onSegment(b1, b2, a2))
  );
}
