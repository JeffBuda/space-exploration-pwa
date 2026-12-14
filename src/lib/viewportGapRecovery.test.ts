import { describe, expect, it } from 'vitest';
import { shouldRecoverBottomGap, type BottomGapRecoveryInput } from './viewportGapRecovery';

// iPhone 15 trace (synopsis §9): baseline 852, stuck at 793 after dismissal.
const base: BottomGapRecoveryInput = {
  keyboardWasOpen: true,
  keyboardOpen: false,
  visualHeight: 793,
  baselineHeight: 852,
};

describe('shouldRecoverBottomGap', () => {
  it('recovers when the keyboard closed and the viewport is still short', () => {
    expect(shouldRecoverBottomGap(base)).toBe(true);
  });

  it('does not recover when the viewport returned exactly to baseline', () => {
    expect(shouldRecoverBottomGap({ ...base, visualHeight: 852 })).toBe(false);
  });

  it('tolerates a subpixel-height difference', () => {
    expect(shouldRecoverBottomGap({ ...base, visualHeight: 851.5 })).toBe(false);
  });

  it('does not recover while the keyboard is still open', () => {
    expect(shouldRecoverBottomGap({ ...base, keyboardOpen: true })).toBe(false);
  });

  it('does not recover when the keyboard was never open', () => {
    expect(shouldRecoverBottomGap({ ...base, keyboardWasOpen: false })).toBe(false);
  });

  it('does not recover without a visual viewport or a baseline', () => {
    expect(shouldRecoverBottomGap({ ...base, visualHeight: null })).toBe(false);
    expect(shouldRecoverBottomGap({ ...base, visualHeight: 0 })).toBe(false);
    expect(shouldRecoverBottomGap({ ...base, baselineHeight: 0 })).toBe(false);
  });

  it('does not recover when Safari chrome legitimately keeps the viewport short', () => {
    // Baseline already excludes the toolbar height, so a toolbar-short
    // viewport (659 of 852) still equals its baseline after dismissal.
    expect(
      shouldRecoverBottomGap({
        keyboardWasOpen: true,
        keyboardOpen: false,
        visualHeight: 659,
        baselineHeight: 659,
      })
    ).toBe(false);
  });
});
