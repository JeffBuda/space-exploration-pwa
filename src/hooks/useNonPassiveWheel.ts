import { useCallback, type RefCallback, type RefObject } from 'react';

/**
 * Ref callback that fills `targetRef` and listens for `wheel` on the element with `passive: false`.
 *
 * React registers `onWheel` as a passive listener, so `preventDefault()` inside it is ignored (the
 * browser logs "Unable to preventDefault inside passive event listener") and the page still
 * scrolls or browser-zooms under a trackpad pinch.
 */
export function useNonPassiveWheel<T extends HTMLElement>(
  targetRef: RefObject<T | null>,
  onWheel: (event: WheelEvent) => void
): RefCallback<T> {
  return useCallback(
    (element: T | null) => {
      targetRef.current = element;
      if (!element) return undefined;
      element.addEventListener('wheel', onWheel, { passive: false });
      return () => {
        element.removeEventListener('wheel', onWheel);
        targetRef.current = null;
      };
    },
    [targetRef, onWheel]
  );
}
