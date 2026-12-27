import { describe, expect, it } from 'vitest';
import { MAP_SELECTION_PEEK_RESERVE_PX, revealOffset } from './mapReveal';

const HEIGHT = 600;
const CLEAR = HEIGHT - MAP_SELECTION_PEEK_RESERVE_PX;

describe('revealOffset', () => {
  it('leaves a star that is clear of the sheet where it is', () => {
    expect(revealOffset(100, HEIGHT)).toBe(0);
    expect(revealOffset(CLEAR, HEIGHT)).toBe(0);
  });

  it('lifts a star under the sheet to the sheet’s top edge', () => {
    expect(revealOffset(CLEAR + 40, HEIGHT)).toBe(-40);
    expect(revealOffset(HEIGHT, HEIGHT)).toBe(-MAP_SELECTION_PEEK_RESERVE_PX);
  });

  it('lifts a star below the visible map by the same rule', () => {
    expect(revealOffset(HEIGHT + 50, HEIGHT)).toBe(CLEAR - (HEIGHT + 50));
  });

  it('never pushes a star off the top of a map shorter than the sheet', () => {
    const offset = revealOffset(100, 120);
    expect(100 + offset).toBeGreaterThanOrEqual(24);
    expect(offset).toBeLessThanOrEqual(0);
  });

  it('honours a custom reserve', () => {
    expect(revealOffset(500, HEIGHT, 200)).toBe(-100);
  });
});
