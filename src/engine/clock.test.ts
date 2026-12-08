import { describe, expect, it } from 'vitest';
import { countDown, TIMER_EPSILON } from './clock';

describe('countDown', () => {
  it('subtracts the elapsed amount', () => {
    expect(countDown(30, 12)).toBe(18);
  });

  it('counts an amount exactly at the epsilon as ended', () => {
    expect(countDown(TIMER_EPSILON, 0)).toBe(0);
  });

  it('never goes below zero', () => {
    expect(countDown(5, 9)).toBe(0);
  });

  it('snaps float residue at or below the epsilon to zero', () => {
    expect(countDown(1, 1 - TIMER_EPSILON / 2)).toBe(0);
    expect(countDown(1, 1 - 4 * TIMER_EPSILON)).toBeGreaterThan(0);
  });

  it('ends a 30 s timer after 1800 steps of 1/60 s', () => {
    let remaining = 30;
    for (let i = 0; i < 1800; i += 1) remaining = countDown(remaining, 1 / 60);
    expect(remaining).toBe(0);
  });
});
