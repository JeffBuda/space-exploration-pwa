import { useEffect, type RefObject } from 'react';

/**
 * Keep a scroll container pinned to its newest content: whenever `changeKey` changes
 * (e.g. the message count), scroll `ref` to the bottom. Presentation only.
 */
export function useScrollToBottom(ref: RefObject<HTMLElement | null>, changeKey: number): void {
  useEffect(() => {
    const element = ref.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [ref, changeKey]);
}
