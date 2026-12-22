import { useEffect } from 'react';
import { isInputViewFocused } from '@/lib/keyboardDetection';
import {
  BOTTOM_GAP_TOLERANCE_PX,
  GAP_RECOVERY_SETTLE_MS,
  MAX_RECOVERY_ATTEMPTS,
  isStandalone,
  measureLargeViewportHeight,
  nudgeViewportScroll,
  shouldRecoverBottomGap,
  viewportShortfallPx,
  type BottomGapRecoveryInput,
} from '@/lib/viewportGapRecovery';
import { KEYBOARD_OPEN_DATA_ATTR } from './useKeyboardTracker';

function readRecoveryInput(viewport: VisualViewport): BottomGapRecoveryInput {
  return {
    standalone: isStandalone(window),
    inputFocused: isInputViewFocused(document.activeElement),
    keyboardOpen: document.documentElement.hasAttribute(KEYBOARD_OPEN_DATA_ATTR),
    visible: document.visibilityState === 'visible',
    visualHeight: viewport.height,
    visualScale: viewport.scale,
    largeHeight: measureLargeViewportHeight(document),
  };
}

/**
 * Heals the iOS bottom gap in an installed app (synopsis §9). WebKit can leave the visual
 * viewport short by the status-bar height after a keyboard or picker closes — or at launch —
 * until a finger pan refreshes it. Once viewport events settle, a viewport still short of
 * `100lvh` with no input view up, no zoom and the page visible gets a brief scripted scroll
 * nudge (at most `MAX_RECOVERY_ATTEMPTS` per stuck episode). The shell itself is sized from
 * `100lvh` in CSS, so this heals `position: fixed` content and `visualViewport` consumers.
 *
 * No-ops without a visual viewport, in a browser tab, and wherever the viewport is full.
 */
export function useViewportGapRecovery(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const later = (): void => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(check, GAP_RECOVERY_SETTLE_MS);
    };

    const check = (): void => {
      timer = null;
      const input = readRecoveryInput(viewport);
      const shortfall = viewportShortfallPx(input);
      if (shortfall <= BOTTOM_GAP_TOLERANCE_PX) {
        attempts = 0;
        return;
      }
      if (!shouldRecoverBottomGap(input)) return;
      if (attempts >= MAX_RECOVERY_ATTEMPTS) return;
      attempts += 1;
      nudgeViewportScroll(window, document);
      later();
    };

    const observer = new MutationObserver(later);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [KEYBOARD_OPEN_DATA_ATTR],
    });
    const sources: readonly [EventTarget, string][] = [
      [viewport, 'resize'],
      [window, 'resize'],
      [window, 'orientationchange'],
      [window, 'pageshow'],
      [document, 'visibilitychange'],
      [document, 'focusout'],
    ];
    sources.forEach(([target, type]) => {
      target.addEventListener(type, later);
    });
    later();
    return (): void => {
      observer.disconnect();
      sources.forEach(([target, type]) => {
        target.removeEventListener(type, later);
      });
      if (timer !== null) clearTimeout(timer);
    };
  }, []);
}
