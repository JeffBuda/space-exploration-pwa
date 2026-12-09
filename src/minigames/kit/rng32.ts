/**
 * A 32-bit generator (mulberry32) as a pure function: the state is one unsigned integer that a
 * sim keeps in its own state, so replaying a log reproduces every draw.
 */

export interface Draw {
  readonly state: number;
  /** Unsigned 32-bit integer. */
  readonly value: number;
}

/** The first state for `seed`; any integer is a valid seed. */
export function rngSeed(seed: number): number {
  return seed >>> 0;
}

export function nextDraw(state: number): Draw {
  const next = (state + 0x6d2b79f5) >>> 0;
  const first = Math.imul(next ^ (next >>> 15), next | 1);
  const second = (first + Math.imul(first ^ (first >>> 7), first | 61)) ^ first;
  const value = second ^ (second >>> 14);
  return { state: next, value: value >>> 0 };
}

/** An integer in `[0, bound)`; `bound` must be a positive integer up to 2^32. */
export function drawBelow(state: number, bound: number): Draw {
  const { state: next, value } = nextDraw(state);
  return { state: next, value: value % bound };
}

/** An integer in `[min, max]`, both inclusive. */
export function drawBetween(state: number, min: number, max: number): Draw {
  const { state: next, value } = drawBelow(state, max - min + 1);
  return { state: next, value: min + value };
}
