import { describe, expect, it } from 'vitest';
import { MAP_SELECTION_PEEK_RESERVE_PX, revealOffset } from './mapReveal';

describe('revealOffset', () => {
  it('leaves a star that is clear of the sheet where it is', () => {
    expect(revealOffset(100, 800)).toBe(0);
    expect(revealOffset(800 - MAP_SELECTION_PEEK_RESERVE_PX, 800)).toBe(0);
  });

  it('pans a star under the sheet up to the sheet’s top edge', () => {
    expect(revealOffset(780, 800)).toBe(-(780 - (800 - MAP_SELECTION_PEEK_RESERVE_PX)));
    expect(780 + revealOffset(780, 800)).toBe(800 - MAP_SELECTION_PEEK_RESERVE_PX);
  });

  it('takes the reserve as a parameter', () => {
    expect(revealOffset(790, 800, 50)).toBe(-40);
    expect(revealOffset(740, 800, 50)).toBe(0);
  });
});
