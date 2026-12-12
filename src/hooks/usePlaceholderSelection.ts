import { useEffect, useRef, type RefObject } from 'react';

/**
 * Re-selects a placeholder range in the container's input after `draft` renders with the
 * inserted completion. Selecting before the controlled value commits would be overwritten
 * (React resets the caret to the end when it sets the value), so the range is queued here
 * and applied in an effect on the new draft.
 */
export function usePlaceholderSelection(
  containerRef: RefObject<HTMLElement | null>,
  draft: string
): (start: number, end: number) => void {
  const pendingRef = useRef<readonly [number, number] | null>(null);

  useEffect(() => {
    const selection = pendingRef.current;
    if (!selection) return;
    pendingRef.current = null;
    const input = containerRef.current?.querySelector('input');
    if (!input) return;
    input.focus();
    input.setSelectionRange(selection[0], selection[1]);
  }, [containerRef, draft]);

  return (start: number, end: number): void => {
    pendingRef.current = [start, end];
  };
}
