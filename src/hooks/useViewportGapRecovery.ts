import { useEffect } from 'react';
import { appendDebugLog } from '@/lib/debugLog';
import { isEditableFocused, nextBaselineHeight } from '@/lib/keyboardDetection';
import { GAP_RECOVERY_SETTLE_MS, shouldRecoverBottomGap } from '@/lib/viewportGapRecovery';
import { VIEWPORT_EXPERIMENTS } from '@/lib/viewportExperiments';
import { KEYBOARD_OPEN_DATA_ATTR } from './useKeyboardTracker';
import { markViewportTrace } from './useViewportDiagnostics';

/**
 * Heals the iOS bottom gap after the soft keyboard closes (synopsis §9):
 * WebKit can leave the visual viewport stuck short of its pre-keyboard height
 * (793 of 852 on iPhone 15), and only a touch pan refreshes it. When the
 * keyboard closes and, once settled, the viewport is still short of the
 * baseline learned while nothing was focused, this runs the same scripted pan
 * as the Debug view's _Nudge scroll_ experiment — make the root the largest
 * viewport tall, scroll a little, scroll back — once per dismissal. Every
 * attempt is traced through `markViewportTrace`, so a device session shows
 * whether the nudge healed the gap (`gap screen=0` afterwards).
 *
 * No-ops where there is no visual viewport, and whenever the viewport returns
 * to its baseline by itself (desktop, Android, Safari toolbars): then
 * `shouldRecoverBottomGap` is false and nothing scrolls.
 */
export function useViewportGapRecovery(): void {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    if (!viewport) return undefined;

    let baselineHeight = 0;
    let keyboardWasOpen = false;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const learnBaseline = (): void => {
      baselineHeight = nextBaselineHeight({
        innerHeight: window.innerHeight,
        visualHeight: viewport.height,
        currentBaselineHeight: baselineHeight,
        editableFocused: isEditableFocused(document.activeElement),
      });
    };

    const clearSettle = (): void => {
      if (settleTimer !== null) clearTimeout(settleTimer);
      settleTimer = null;
    };

    const recover = (): void => {
      settleTimer = null;
      const keyboardOpen = root.hasAttribute(KEYBOARD_OPEN_DATA_ATTR);
      const recoverNow = shouldRecoverBottomGap({
        keyboardWasOpen,
        keyboardOpen,
        visualHeight: viewport.height,
        baselineHeight,
      });
      keyboardWasOpen = false;
      if (!recoverNow) return;
      appendDebugLog(
        'gap-recovery',
        `viewport stuck at ${String(viewport.height)} of baseline ${String(baselineHeight)} after keyboard close; nudging scroll`,
        Date.now(),
        'render'
      );
      VIEWPORT_EXPERIMENTS.find((experiment) => experiment.id === 'nudge-scroll')?.run({
        win: window,
        doc: document,
        log: markViewportTrace,
      });
    };

    const handleKeyboardFlag = (): void => {
      if (root.hasAttribute(KEYBOARD_OPEN_DATA_ATTR)) {
        keyboardWasOpen = true;
        clearSettle();
        return;
      }
      if (!keyboardWasOpen) return;
      clearSettle();
      settleTimer = setTimeout(recover, GAP_RECOVERY_SETTLE_MS);
    };

    const observer = new MutationObserver(handleKeyboardFlag);
    observer.observe(root, { attributes: true, attributeFilter: [KEYBOARD_OPEN_DATA_ATTR] });
    learnBaseline();
    viewport.addEventListener('resize', learnBaseline);
    window.addEventListener('resize', learnBaseline);
    return (): void => {
      observer.disconnect();
      viewport.removeEventListener('resize', learnBaseline);
      window.removeEventListener('resize', learnBaseline);
      clearSettle();
    };
  }, []);
}
