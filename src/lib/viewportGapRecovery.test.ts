// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NUDGE_SCROLL_PX,
  VIEWPORT_NUDGE_ATTR,
  isStandalone,
  measureLargeViewportHeight,
  nudgeViewportScroll,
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

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  Reflect.deleteProperty(window.navigator, 'standalone');
  document.documentElement.removeAttribute(VIEWPORT_NUDGE_ATTR);
  document.body.innerHTML = '';
});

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

describe('isStandalone', () => {
  it('is true for the iOS flag and for the standalone display mode, false in a tab', () => {
    Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
    expect(isStandalone(window)).toBe(false);
    Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true });
    expect(isStandalone(window)).toBe(true);
    Reflect.deleteProperty(window.navigator, 'standalone');
    Object.defineProperty(window, 'matchMedia', {
      value: () => ({ matches: true }),
      configurable: true,
    });
    expect(isStandalone(window)).toBe(true);
  });
});

describe('measureLargeViewportHeight', () => {
  it('reads 100lvh from a transient probe that is removed afterwards', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element
    ) {
      const height = this.getAttribute('data-viewport-probe') === 'lvh' ? 852 : 0;
      return { height, top: 0, bottom: height, left: 0, right: 0, width: 0 } as DOMRect;
    });
    expect(measureLargeViewportHeight(document)).toBe(852);
    expect(document.querySelector('[data-viewport-probe]')).toBeNull();
  });
});

describe('nudgeViewportScroll', () => {
  it('marks the root tall, scrolls down, and returns to top after two animation frames', () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo;

    nudgeViewportScroll(window, document);
    expect(document.documentElement.getAttribute(VIEWPORT_NUDGE_ATTR)).toBe('tall');
    expect(scrollTo).toHaveBeenCalledWith(0, NUDGE_SCROLL_PX);

    vi.advanceTimersToNextFrame();
    expect(document.documentElement.getAttribute(VIEWPORT_NUDGE_ATTR)).toBe('tall');

    vi.advanceTimersToNextFrame();
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    expect(document.documentElement.hasAttribute(VIEWPORT_NUDGE_ATTR)).toBe(false);
  });
});
