import { describe, expect, it } from 'vitest';
import { resolveAppHeightPx } from './viewportHeight';

describe('resolveAppHeightPx', () => {
  it('uses the visual viewport height while the keyboard is up', () => {
    expect(resolveAppHeightPx({ innerHeight: 844, visualHeight: 520, visualScale: 1 })).toBe(520);
  });

  it('returns to the full height when the keyboard closes', () => {
    expect(resolveAppHeightPx({ innerHeight: 844, visualHeight: 844, visualScale: 1 })).toBe(844);
  });

  it('rounds fractional visual heights', () => {
    expect(resolveAppHeightPx({ innerHeight: 844, visualHeight: 520.6, visualScale: 1 })).toBe(521);
  });

  it('falls back to innerHeight without a visual viewport', () => {
    expect(resolveAppHeightPx({ innerHeight: 844, visualHeight: null, visualScale: 1 })).toBe(844);
  });

  it('falls back to innerHeight when the visual viewport reports nothing', () => {
    expect(resolveAppHeightPx({ innerHeight: 844, visualHeight: 0, visualScale: 1 })).toBe(844);
  });

  it('ignores the scaled visual height while pinch-zoomed', () => {
    expect(resolveAppHeightPx({ innerHeight: 844, visualHeight: 422, visualScale: 2 })).toBe(844);
  });
});
