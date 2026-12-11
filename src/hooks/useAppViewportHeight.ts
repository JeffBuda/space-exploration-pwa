import { useEffect } from 'react';
import {
  nextBaselineHeight,
  resolveKeyboardOpen,
  resolveVisualViewportRect,
} from '@/lib/viewportHeight';

/** CSS variable the app shell (`Screen`) sizes itself with. */
export const APP_HEIGHT_VAR = '--app-height';

/** CSS variable the shell translates by: the visual viewport's pan within the layout page. */
export const APP_OFFSET_TOP_VAR = '--app-offset-top';

/** Root dataset flag (`data-keyboard-open`) `useKeyboardOpen` mirrors into React state. */
export const KEYBOARD_OPEN_DATA_ATTR = 'data-keyboard-open';

/** Delay after focus leaves a field before re-checking the settled viewport geometry. */
const KEYBOARD_SETTLE_MS = 350;

const EDITABLE_INPUT_TYPES = new Set(['', 'text', 'search', 'url', 'tel', 'email', 'password']);

/** Whether the focused element is a text field the soft keyboard belongs to. */
function isEditableFocused(element: Element | null): boolean {
  if (!element) return false;
  if (element.tagName === 'TEXTAREA') return true;
  if (element.tagName === 'INPUT') {
    return EDITABLE_INPUT_TYPES.has((element as HTMLInputElement).type.toLowerCase());
  }
  return (element as HTMLElement).isContentEditable;
}

/**
 * Keeps `--app-height` / `--app-offset-top` on the root element equal to the live visual
 * viewport rect, and mirrors keyboard visibility into `data-keyboard-open` for
 * `useKeyboardOpen`. The shell falls back to `100dvh` with no offset while the variables
 * are unset (e.g. stories).
 *
 * Sizing from the live rect (height + pan) instead of a remembered full height is what
 * removes the dead band below the app: iOS pans the visual viewport to reveal a focused
 * field and can leave it panned (with heights stuck short) after the keyboard closes, so
 * a top-anchored shell of any remembered height either leaves blank below it or pushes
 * its own bottom off-screen. A shell translated by the pan and sized to the visual height
 * covers exactly what is displayed in every state. The remembered baseline is kept only
 * as the reference for keyboard detection, and is learned solely while no field is
 * focused so keyboard-shrunk measurements cannot corrupt it. Presentation only; no game
 * state involved.
 */
export function useAppViewportHeight(): void {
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
      const keyboardOpen = resolveKeyboardOpen({
        visualHeight,
        baselineHeight,
        editableFocused,
      });
      const rect = resolveVisualViewportRect({
        innerHeight: window.innerHeight,
        visualHeight,
        visualOffsetTop: viewport?.offsetTop ?? 0,
        visualScale: viewport?.scale ?? 1,
      });
      if (rect.heightPx > 0) {
        root.style.setProperty(APP_HEIGHT_VAR, `${rect.heightPx}px`);
      }
      root.style.setProperty(APP_OFFSET_TOP_VAR, `${rect.offsetTopPx}px`);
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
      if (!isEditableFocused(document.activeElement)) baselineHeight = 0;
      apply();
    };

    const handleOrientationChange = (): void => {
      // Portrait/landscape swap the lengths; the baseline is stale.
      baselineHeight = 0;
      apply();
      requestAnimationFrame(apply);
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
      root.style.removeProperty(APP_HEIGHT_VAR);
      root.style.removeProperty(APP_OFFSET_TOP_VAR);
      root.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
    };
  }, []);
}
