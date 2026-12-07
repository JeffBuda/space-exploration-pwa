import { useSyncExternalStore } from 'react';

function getMediaQueryList(query: string): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(query);
}

/**
 * Subscribe to a CSS media query. Layout-only: it chooses WHERE a pane is mounted
 * (so heavy panes such as the star map mount once) and never owns game state.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = getMediaQueryList(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    () => getMediaQueryList(query)?.matches ?? false,
    () => false
  );
}
