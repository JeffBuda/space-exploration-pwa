import { useEffect } from 'react';
import { resolveAppHeightPx } from '@/lib/viewportHeight';

/** CSS variable the app shell (`Screen`) sizes itself with. */
export const APP_HEIGHT_VAR = '--app-height';

/**
 * Keeps `--app-height` on the root element equal to the current viewport height.
 * The shell falls back to `100dvh` while the variable is unset (e.g. stories).
 *
 * Why not trust `100dvh` alone: on iOS (standalone PWA, and Safari after the
 * soft keyboard dismisses) the `dvh` unit can stay stuck at the keyboard-open
 * height, leaving the whole app floating above the bottom edge until some
 * interaction forces a relayout. Rewriting the variable on every visual
 * viewport resize forces that relayout with the restored height. Presentation
 * only; no game state involved.
 */
export function useAppViewportHeight(): void {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const apply = (): void => {
      const heightPx = resolveAppHeightPx({
        innerHeight: window.innerHeight,
        visualHeight: viewport?.height ?? null,
        visualScale: viewport?.scale ?? 1,
      });
      if (heightPx > 0) {
        root.style.setProperty(APP_HEIGHT_VAR, `${heightPx}px`);
      }
    };
    apply();
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    viewport?.addEventListener('resize', apply);
    return (): void => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
      viewport?.removeEventListener('resize', apply);
      root.style.removeProperty(APP_HEIGHT_VAR);
    };
  }, []);
}
