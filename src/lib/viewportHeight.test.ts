import { describe, expect, it } from 'vitest';
import {
  KEYBOARD_GAP_PX,
  resolveAppHeightPx,
  resolveFullHeight,
  resolveKeyboardOpen,
} from './viewportHeight';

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

  it('uses the remembered full height once the keyboard is down, even if heights read stuck', () => {
    // iOS can leave inner/visual heights at the keyboard-open size after dismissal.
    expect(
      resolveAppHeightPx({
        innerHeight: 520,
        visualHeight: 520,
        visualScale: 1,
        fullHeight: 844,
        editableFocused: false,
      })
    ).toBe(844);
  });

  it('uses the shrunk visual height while a field is focused and the keyboard is up', () => {
    expect(
      resolveAppHeightPx({
        innerHeight: 844,
        visualHeight: 520,
        visualScale: 1,
        fullHeight: 844,
        editableFocused: true,
      })
    ).toBe(520);
  });
});

describe('resolveKeyboardOpen', () => {
  it('is open only when a focused field loses more than the gap threshold', () => {
    expect(resolveKeyboardOpen({ visualHeight: 520, fullHeight: 844, editableFocused: true })).toBe(
      true
    );
    expect(
      resolveKeyboardOpen({
        visualHeight: 844 - KEYBOARD_GAP_PX,
        fullHeight: 844,
        editableFocused: true,
      })
    ).toBe(false);
  });

  it('is closed with no focused field, however short the viewport reads', () => {
    expect(
      resolveKeyboardOpen({ visualHeight: 520, fullHeight: 844, editableFocused: false })
    ).toBe(false);
  });

  it('is closed without a visual viewport', () => {
    expect(
      resolveKeyboardOpen({ visualHeight: null, fullHeight: 844, editableFocused: true })
    ).toBe(false);
  });
});

describe('resolveFullHeight', () => {
  it('remembers the tallest layout/visual height and never shrinks', () => {
    expect(resolveFullHeight({ innerHeight: 520, visualHeight: 520, currentFullHeight: 844 })).toBe(
      844
    );
    expect(resolveFullHeight({ innerHeight: 844, visualHeight: 520, currentFullHeight: 0 })).toBe(
      844
    );
  });

  it('credits the visual viewport offset when the page is panned', () => {
    expect(
      resolveFullHeight({
        innerHeight: 400,
        visualHeight: 400,
        visualOffsetTop: 120,
        currentFullHeight: 0,
      })
    ).toBe(520);
  });
});
