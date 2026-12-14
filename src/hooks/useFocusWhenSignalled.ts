import { useEffect, type RefObject } from 'react';

/**
 * Focuses the first `input` inside `containerRef` whenever `signal` changes
 * to a positive value. Signal 0 is the initial state and never focuses, so a
 * field that starts visible (unsupported-browser fallback) does not pop the
 * soft keyboard on mount; an explicit player action bumps the signal.
 */
export function useFocusWhenSignalled(
  containerRef: RefObject<HTMLElement | null>,
  signal: number
): void {
  useEffect(() => {
    if (signal > 0) containerRef.current?.querySelector('input')?.focus();
  }, [containerRef, signal]);
}
