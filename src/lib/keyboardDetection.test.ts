import { describe, expect, it } from 'vitest';
import { KEYBOARD_GAP_PX, nextBaselineHeight, resolveKeyboardOpen } from './keyboardDetection';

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
