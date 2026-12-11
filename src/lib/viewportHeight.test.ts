import { describe, expect, it } from 'vitest';
import {
  KEYBOARD_GAP_PX,
  nextBaselineHeight,
  resolveKeyboardOpen,
  resolveVisualViewportRect,
} from './viewportHeight';

describe('resolveVisualViewportRect', () => {
  it('uses the visual viewport height while the keyboard is up', () => {
    expect(
      resolveVisualViewportRect({ innerHeight: 844, visualHeight: 520, visualScale: 1 })
    ).toEqual({ heightPx: 520, offsetTopPx: 0 });
  });

  it('reports the full height with no pan when the keyboard closes', () => {
    expect(
      resolveVisualViewportRect({ innerHeight: 844, visualHeight: 844, visualScale: 1 })
    ).toEqual({ heightPx: 844, offsetTopPx: 0 });
  });

  it('carries the pan iOS leaves behind after dismissal, so the shell can follow it', () => {
    // Keyboard closed (visual height restored) but the visual viewport is still panned
    // 324px: a top-anchored 844px shell would leave a 324px dead band below it.
    expect(
      resolveVisualViewportRect({
        innerHeight: 844,
        visualHeight: 844,
        visualOffsetTop: 324,
        visualScale: 1,
      })
    ).toEqual({ heightPx: 844, offsetTopPx: 324 });
  });

  it('covers the displayed slice when heights read stuck-short with a pan', () => {
    expect(
      resolveVisualViewportRect({
        innerHeight: 520,
        visualHeight: 520,
        visualOffsetTop: 324,
        visualScale: 1,
      })
    ).toEqual({ heightPx: 520, offsetTopPx: 324 });
  });

  it('rounds fractional visual heights and offsets', () => {
    expect(
      resolveVisualViewportRect({
        innerHeight: 844,
        visualHeight: 520.6,
        visualOffsetTop: 100.4,
        visualScale: 1,
      })
    ).toEqual({ heightPx: 521, offsetTopPx: 100 });
  });

  it('falls back to innerHeight at the origin without a visual viewport', () => {
    expect(
      resolveVisualViewportRect({ innerHeight: 844, visualHeight: null, visualScale: 1 })
    ).toEqual({ heightPx: 844, offsetTopPx: 0 });
    expect(
      resolveVisualViewportRect({
        innerHeight: 844,
        visualHeight: 0,
        visualOffsetTop: 200,
        visualScale: 1,
      })
    ).toEqual({ heightPx: 844, offsetTopPx: 0 });
  });

  it('ignores the scaled visual rect while pinch-zoomed', () => {
    expect(
      resolveVisualViewportRect({
        innerHeight: 844,
        visualHeight: 422,
        visualOffsetTop: 100,
        visualScale: 2,
      })
    ).toEqual({ heightPx: 844, offsetTopPx: 0 });
  });

  it('never reports a negative offset', () => {
    expect(
      resolveVisualViewportRect({
        innerHeight: 844,
        visualHeight: 844,
        visualOffsetTop: -40,
        visualScale: 1,
      })
    ).toEqual({ heightPx: 844, offsetTopPx: 0 });
  });
});

describe('resolveKeyboardOpen', () => {
  it('is open only when a focused field loses more than the gap threshold', () => {
    expect(
      resolveKeyboardOpen({ visualHeight: 520, baselineHeight: 844, editableFocused: true })
    ).toBe(true);
    expect(
      resolveKeyboardOpen({
        visualHeight: 844 - KEYBOARD_GAP_PX,
        baselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(false);
  });

  it('is closed with no focused field, however short the viewport reads', () => {
    expect(
      resolveKeyboardOpen({ visualHeight: 520, baselineHeight: 844, editableFocused: false })
    ).toBe(false);
  });

  it('is closed without a visual viewport', () => {
    expect(
      resolveKeyboardOpen({ visualHeight: null, baselineHeight: 844, editableFocused: true })
    ).toBe(false);
  });
});

describe('nextBaselineHeight', () => {
  it('learns the tallest unfocused height and never shrinks on its own', () => {
    expect(nextBaselineHeight({ innerHeight: 844, visualHeight: 844 })).toBe(844);
    expect(
      nextBaselineHeight({
        innerHeight: 520,
        visualHeight: 520,
        currentBaselineHeight: 844,
      })
    ).toBe(844);
  });

  it('does not learn from keyboard-shrunk heights while a field is focused', () => {
    expect(
      nextBaselineHeight({
        innerHeight: 520,
        visualHeight: 520,
        currentBaselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(844);
  });

  it('still learns a first baseline from a focused mount, then freezes it', () => {
    expect(nextBaselineHeight({ innerHeight: 844, visualHeight: 844, editableFocused: true })).toBe(
      844
    );
    expect(
      nextBaselineHeight({
        innerHeight: 520,
        visualHeight: 520,
        currentBaselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(844);
  });

  it('credits the visual height when it exceeds the layout height', () => {
    expect(nextBaselineHeight({ innerHeight: 700, visualHeight: 844 })).toBe(844);
  });
});
