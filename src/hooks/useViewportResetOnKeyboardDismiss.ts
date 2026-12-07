import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { resetDisplacedScroll } from '@/lib/viewportReset';

/**
 * Returns `scheduleReset`: call it from an input's `onBlur`. It queues one
 * `requestAnimationFrame` that returns the page and the anchor's ancestors to scroll 0,0.
 * It also fires when `window.visualViewport` grows back to the full window height (the iOS
 * keyboard closing without a blur, e.g. the Done button), so dismissing the keyboard always
 * lands the view back where it started. Presentation only; no game state involved.
 */
export function useViewportResetOnKeyboardDismiss(
  anchorRef: RefObject<HTMLElement | null>
): () => void {
  const frameRef = useRef<number | null>(null);

  const scheduleReset = useCallback((): void => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      resetDisplacedScroll(anchorRef.current, window);
    });
  }, [anchorRef]);

  useEffect((): (() => void) | void => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const handleResize = (): void => {
      if (viewport.height >= window.innerHeight - 1) scheduleReset();
    };
    viewport.addEventListener('resize', handleResize);
    return (): void => {
      viewport.removeEventListener('resize', handleResize);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [scheduleReset]);

  return scheduleReset;
}
