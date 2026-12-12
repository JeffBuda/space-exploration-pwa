/** Integer 2D vectors; every operation returns a new vector. */

export interface Vec {
  readonly x: number;
  readonly y: number;
}

export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });

export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });

export const scale = (a: Vec, factor: number): Vec => ({ x: a.x * factor, y: a.y * factor });

export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;

/** Positive when `b` lies counter-clockwise of `a`. */
export const cross = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;

export const lengthSquared = (a: Vec): number => dot(a, a);

export const distanceSquared = (a: Vec, b: Vec): number => lengthSquared(sub(a, b));
