import { useEffect } from 'react';
import { appendDebugLog } from '@/lib/debugLog';
import { isInputViewFocused } from '@/lib/keyboardDetection';
import { VIEWPORT_EXPERIMENTS } from '@/lib/viewportExperiments';
import {
  BOTTOM_GAP_TOLERANCE_PX,
  GAP_RECOVERY_SETTLE_MS,
  MAX_RECOVERY_ATTEMPTS,
  shouldRecoverBottomGap,
  viewportShortfallPx,
  type BottomGapRecoveryInput,
} from '@/lib/viewportGapRecovery';
import { isStandalone, measureLargeViewportHeight } from '@/lib/viewportSnapshot';
import { KEYBOARD_OPEN_DATA_ATTR } from './useKeyboardTracker';
import { markViewportTrace } from './useViewportDiagnostics';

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

function logRecovery(message: string): void {
  appendDebugLog('gap-recovery', message, Date.now(), 'render');
}

function describeHeights({ visualHeight, largeHeight }: BottomGapRecoveryInput): string {
  return `viewport ${String(visualHeight)} of ${String(largeHeight)}`;
}

/** The Debug view's _Nudge scroll_ experiment: the scripted version of the pan that refreshes iOS. */
function nudgeScroll(): void {
  VIEWPORT_EXPERIMENTS.find((experiment) => experiment.id === 'nudge-scroll')?.run({
    win: window,
    doc: document,
    log: markViewportTrace,
  });
}

/**
 * Heals the iOS bottom gap in an installed app (synopsis §9). WebKit can leave the visual
 * viewport short by the status-bar height after a keyboard or picker closes — or at launch —
 * until a finger pan refreshes it. Once the viewport events settle, a viewport still short of
 * `100lvh` with no input view up, no zoom and the page visible gets the same scripted pan as
 * the Debug view's _Nudge scroll_: at most `MAX_RECOVERY_ATTEMPTS` per stuck episode, each
 * traced, with a `healed` or `still stuck` line afterwards so a device log says whether a
 * programmatic scroll reaches the native refresh at all. The shell itself is sized from
 * `100lvh` in CSS, so this heals `position: fixed` content and `visualViewport` consumers, not
 * the layout.
 *
 * No-ops without a visual viewport, in a browser tab, and wherever the viewport is full.
 */
export function useViewportGapRecovery(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let verifying = false;

    const later = (): void => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(check, GAP_RECOVERY_SETTLE_MS);
    };

    const check = (): void => {
      timer = null;
      const input = readRecoveryInput(viewport);
      const shortfall = viewportShortfallPx(input);
      if (shortfall <= BOTTOM_GAP_TOLERANCE_PX) {
        if (verifying)
          logRecovery(`healed: ${describeHeights(input)} after ${String(attempts)} nudge(s)`);
        verifying = false;
        attempts = 0;
        return;
      }
      if (!shouldRecoverBottomGap(input)) return;
      if (attempts >= MAX_RECOVERY_ATTEMPTS) {
        if (verifying)
          logRecovery(`still stuck: ${describeHeights(input)} after ${String(attempts)} nudges`);
        verifying = false;
        return;
      }
      attempts += 1;
      verifying = true;
      logRecovery(
        `${describeHeights(input)} (short ${String(shortfall)}px); nudging scroll ${String(attempts)}/${String(MAX_RECOVERY_ATTEMPTS)}`
      );
      nudgeScroll();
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
