import { useEffect } from 'react';
import { appendDebugLog } from '@/lib/debugLog';
import { nextBaselineHeight, resolveKeyboardOpen } from '@/lib/keyboardDetection';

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
 * Mirrors "the soft keyboard is up" into `data-keyboard-open` on the root element for
 * `useKeyboardOpen`: a text field is focused and the visual viewport lost more than the
 * keyboard gap against a baseline height learned while no field was focused. Layouts use the
 * flag to hide their chrome and give the chat the height.
 *
 * It only reports; the shell is always `100dvh` and nothing here resizes or pans it. Every
 * change of the flag or the baseline goes to the Debug log, so a device trace shows whether the
 * baseline survives a dismissal. Presentation only; no game state involved.
 */
export function useKeyboardTracker(): void {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let baselineHeight = 0;
    let loggedState = '';
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const apply = (reason: string): void => {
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
      const state = `open=${String(keyboardOpen)} baseline=${String(baselineHeight)}`;
      if (state === loggedState) return;
      loggedState = state;
      const seen = `vvh=${String(visualHeight)} inner=${String(window.innerHeight)}`;
      appendDebugLog(
        'keyboard',
        `${state} ${seen} focused=${String(editableFocused)} via ${reason}`
      );
    };

    // A plain window resize while nothing is focused is a real viewport change
    // (desktop drag, rotation without an orientation event): forget the baseline
    // and re-learn it from the new size. While a field is focused a resize may be
    // iOS reporting keyboard geometry, so the baseline is left alone.
    const handleWindowResize = (): void => {
      if (!isEditableFocused(document.activeElement)) {
        baselineHeight = 0;
        loggedState = '';
      }
      apply('window resize');
    };

    const handleOrientationChange = (): void => {
      // Portrait/landscape swap the lengths; the baseline is stale.
      baselineHeight = 0;
      loggedState = '';
      apply('orientationchange');
      requestAnimationFrame(() => {
        apply('orientationchange frame');
      });
    };

    const handleFocusIn = (): void => {
      apply('focusin');
    };
    const handleViewportChange = (): void => {
      apply('visualViewport');
    };

    // Timer only, deliberately: applying immediately on every focusout would let
    // layout changes that move focus (the keyboard-open chrome hiding itself)
    // recompute the flag off again in the same breath.
    const scheduleSettle = (): void => {
      if (settleTimer !== null) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        apply('focusout settle');
      }, KEYBOARD_SETTLE_MS);
    };

    apply('mount');
    window.addEventListener('resize', handleWindowResize);
    window.addEventListener('orientationchange', handleOrientationChange);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', scheduleSettle);
    viewport?.addEventListener('resize', handleViewportChange);
    viewport?.addEventListener('scroll', handleViewportChange);
    return (): void => {
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('orientationchange', handleOrientationChange);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', scheduleSettle);
      viewport?.removeEventListener('resize', handleViewportChange);
      viewport?.removeEventListener('scroll', handleViewportChange);
      if (settleTimer !== null) clearTimeout(settleTimer);
      root.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
    };
  }, []);
}
