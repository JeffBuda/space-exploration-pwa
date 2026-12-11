import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { resetDisplacedScroll } from '@/lib/viewportReset';

/**
 * Returns `scheduleReset`: call it from an input's `onBlur`. It queues one
 * `requestAnimationFrame` that returns the page and the anchor's ancestors to scroll 0,0.
 * It also fires when `window.visualViewport` grows back to the full window height (the iOS
 * keyboard closing without a blur, e.g. the Done button), and when the visual viewport
 * finishes scrolling back itself — iOS can settle its offset after the resize, which would
 * otherwise leave the app floating above the bottom edge with dead space below the drawer.
 * Presentation only; no game state involved.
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

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const keyboardClosed = (): boolean => viewport.height >= window.innerHeight - 1;
    const handleResize = (): void => {
      if (keyboardClosed()) scheduleReset();
    };
    const handleScroll = (): void => {
      if (keyboardClosed() && (viewport.offsetTop > 0 || window.scrollY > 0)) scheduleReset();
    };
    viewport.addEventListener('resize', handleResize);
    viewport.addEventListener('scroll', handleScroll);
    return (): void => {
      viewport.removeEventListener('resize', handleResize);
      viewport.removeEventListener('scroll', handleScroll);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [scheduleReset]);

  return scheduleReset;
}
