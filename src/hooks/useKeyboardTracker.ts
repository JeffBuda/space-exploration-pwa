import { useEffect } from 'react';
import {
  isEditableFocused,
  nextBaselineHeight,
  resolveKeyboardOpen,
} from '@/lib/keyboardDetection';

/** Root dataset flag (`data-keyboard-open`) `useKeyboardOpen` mirrors into React state. */
export const KEYBOARD_OPEN_DATA_ATTR = 'data-keyboard-open';

/** Delay after focus leaves a field before re-checking the settled viewport geometry. */
const KEYBOARD_SETTLE_MS = 350;

/**
 * Mirrors "the soft keyboard is up" into `data-keyboard-open` on the root element for
 * `useKeyboardOpen`: a text field is focused and the visual viewport lost more than the
 * keyboard gap against a baseline height learned while no field was focused. Layouts use the
 * flag to hide their chrome and give the chat the height.
 *
 * It only reports; nothing here resizes or pans the shell. Presentation only; no game state
 * involved.
 */
export function useKeyboardTracker(): void {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let baselineHeight = 0;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const apply = (): void => {
      const visualHeight = viewport?.height ?? null;
      const editableFocused = isEditableFocused(document.activeElement);
      baselineHeight = nextBaselineHeight({
        innerHeight: window.innerHeight,
        visualHeight,
        currentBaselineHeight: baselineHeight,
        editableFocused,
      });
      const keyboardOpen = resolveKeyboardOpen({ visualHeight, baselineHeight, editableFocused });
      if (keyboardOpen) {
        root.setAttribute(KEYBOARD_OPEN_DATA_ATTR, 'true');
      } else {
        root.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
      }
    };

    // A plain window resize while nothing is focused is a real viewport change
    // (desktop drag, rotation without an orientation event): forget the baseline
    // and re-learn it from the new size. While a field is focused a resize may be
    // iOS reporting keyboard geometry, so the baseline is left alone.
    const handleWindowResize = (): void => {
      if (!isEditableFocused(document.activeElement)) {
        baselineHeight = 0;
      }
      apply();
    };

    const handleOrientationChange = (): void => {
      // Portrait/landscape swap the lengths; the baseline is stale.
      baselineHeight = 0;
      apply();
      requestAnimationFrame(() => {
        apply();
      });
    };

    // Timer only, deliberately: applying immediately on every focusout would let
    // layout changes that move focus (the keyboard-open chrome hiding itself)
    // recompute the flag off again in the same breath.
    const scheduleSettle = (): void => {
      if (settleTimer !== null) clearTimeout(settleTimer);
      settleTimer = setTimeout(apply, KEYBOARD_SETTLE_MS);
    };

    apply();
    window.addEventListener('resize', handleWindowResize);
    window.addEventListener('orientationchange', handleOrientationChange);
    document.addEventListener('focusin', apply);
    document.addEventListener('focusout', scheduleSettle);
    viewport?.addEventListener('resize', apply);
    viewport?.addEventListener('scroll', apply);
    return (): void => {
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('orientationchange', handleOrientationChange);
      document.removeEventListener('focusin', apply);
      document.removeEventListener('focusout', scheduleSettle);
      viewport?.removeEventListener('resize', apply);
      viewport?.removeEventListener('scroll', apply);
      if (settleTimer !== null) clearTimeout(settleTimer);
      root.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
    };
  }, []);
}
