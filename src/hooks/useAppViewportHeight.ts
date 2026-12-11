import { useEffect } from 'react';
import { resolveAppHeightPx, resolveFullHeight, resolveKeyboardOpen } from '@/lib/viewportHeight';

/** CSS variable the app shell (`Screen`) sizes itself with. */
export const APP_HEIGHT_VAR = '--app-height';

/** Root dataset flag (`data-keyboard-open`) `useKeyboardOpen` mirrors into React state. */
export const KEYBOARD_OPEN_DATA_ATTR = 'data-keyboard-open';

/** Delay after focus leaves a field before re-checking the settled viewport height. */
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
 * Keeps `--app-height` on the root element equal to the current viewport height
 * — the visual height while the soft keyboard is up, the remembered full height
 * otherwise — and mirrors keyboard visibility into `data-keyboard-open` for
 * `useKeyboardOpen`. The shell falls back to `100dvh` while the variable is
 * unset (e.g. stories).
 *
 * Why not trust `100dvh` alone: on iOS (standalone PWA, and Safari after the
 * soft keyboard dismisses) the `dvh` unit can stay stuck at the keyboard-open
 * height, leaving the whole app floating above the bottom edge until some
 * interaction forces a relayout. Rewriting the variable on every visual
 * viewport resize/scroll forces that relayout with the restored height, and
 * the remembered full height (plus a settle re-check after focus leaves a
 * field) covers the case where iOS reports the stuck height and then fires no
 * further event. Presentation only; no game state involved.
 */
export function useAppViewportHeight(): void {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let fullHeight = 0;
    let keyboardOpenNow = false;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const apply = (): void => {
      const visualHeight = viewport?.height ?? null;
      fullHeight = resolveFullHeight({
        innerHeight: window.innerHeight,
        visualHeight,
        visualOffsetTop: viewport?.offsetTop ?? 0,
        currentFullHeight: fullHeight,
      });
      const editableFocused = isEditableFocused(document.activeElement);
      const keyboardOpen = resolveKeyboardOpen({
        visualHeight,
        fullHeight,
        editableFocused,
      });
      keyboardOpenNow = keyboardOpen;
      const heightPx = resolveAppHeightPx({
        innerHeight: window.innerHeight,
        visualHeight,
        visualScale: viewport?.scale ?? 1,
        fullHeight,
        editableFocused,
      });
      if (heightPx > 0) {
        root.style.setProperty(APP_HEIGHT_VAR, `${heightPx}px`);
      }
      if (keyboardOpen) {
        root.setAttribute(KEYBOARD_OPEN_DATA_ATTR, 'true');
      } else {
        root.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
      }
    };

    // A plain window resize is a real viewport change (desktop drag, rotation
    // without an orientation event): forget the remembered height and trust the
    // new one — unless the keyboard was just up, when the resize may be iOS
    // reporting the stuck keyboard-open height on dismissal.
    const handleWindowResize = (): void => {
      if (!keyboardOpenNow) fullHeight = 0;
      apply();
    };

    const handleOrientationChange = (): void => {
      // Portrait/landscape swap the lengths; the remembered height is stale.
      fullHeight = 0;
      apply();
      requestAnimationFrame(apply);
    };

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
      root.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
    };
  }, []);
}
