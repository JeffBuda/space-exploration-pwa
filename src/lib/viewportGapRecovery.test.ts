import { describe, expect, it } from 'vitest';
import {
  shouldRecoverBottomGap,
  viewportShortfallPx,
  type BottomGapRecoveryInput,
} from './viewportGapRecovery';

// iPhone 15 trace (synopsis §9): 100lvh stays 852 while the visual viewport sticks at 793.
const stuck: BottomGapRecoveryInput = {
  standalone: true,
  inputFocused: false,
  keyboardOpen: false,
  visible: true,
  visualHeight: 793,
  visualScale: 1,
  largeHeight: 852,
};

describe('viewportShortfallPx', () => {
  it('is how far the visual viewport is short of the large viewport', () => {
    expect(viewportShortfallPx(stuck)).toBe(59);
  });

  it('is zero for a full viewport, even one taller than lvh', () => {
    expect(viewportShortfallPx({ ...stuck, visualHeight: 852 })).toBe(0);
    expect(viewportShortfallPx({ ...stuck, visualHeight: 860 })).toBe(0);
  });

  it('is zero when it cannot be judged', () => {
    expect(viewportShortfallPx({ ...stuck, visualHeight: null })).toBe(0);
    expect(viewportShortfallPx({ ...stuck, visualHeight: 0 })).toBe(0);
    expect(viewportShortfallPx({ ...stuck, largeHeight: 0 })).toBe(0);
  });

  it('is zero while pinch-zoomed, which shrinks the visual viewport legitimately', () => {
    expect(viewportShortfallPx({ ...stuck, visualScale: 1.5 })).toBe(0);
    expect(viewportShortfallPx({ ...stuck, visualScale: 1.005 })).toBe(59);
  });
});

describe('shouldRecoverBottomGap', () => {
  it('recovers an installed app whose viewport is stuck short with nothing to explain it', () => {
    expect(shouldRecoverBottomGap(stuck)).toBe(true);
  });

  it('tolerates a one-pixel difference', () => {
    expect(shouldRecoverBottomGap({ ...stuck, visualHeight: 851 })).toBe(false);
    expect(shouldRecoverBottomGap({ ...stuck, visualHeight: 850 })).toBe(true);
  });

  it('does not recover a full viewport', () => {
    expect(shouldRecoverBottomGap({ ...stuck, visualHeight: 852 })).toBe(false);
  });

  it('does not recover in a browser tab, where toolbars always make lvh taller', () => {
    expect(shouldRecoverBottomGap({ ...stuck, standalone: false })).toBe(false);
  });

  it('does not recover while an input view is up', () => {
    expect(shouldRecoverBottomGap({ ...stuck, inputFocused: true })).toBe(false);
    expect(shouldRecoverBottomGap({ ...stuck, keyboardOpen: true })).toBe(false);
  });

  it('does not recover a page that is not on screen', () => {
    expect(shouldRecoverBottomGap({ ...stuck, visible: false })).toBe(false);
  });

  it('does not recover without a visual viewport or while zoomed', () => {
    expect(shouldRecoverBottomGap({ ...stuck, visualHeight: null })).toBe(false);
    expect(shouldRecoverBottomGap({ ...stuck, visualScale: 2 })).toBe(false);
  });
});
