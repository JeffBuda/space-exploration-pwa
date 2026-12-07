/**
 * iOS leaves the page scrolled/zoomed-looking after the soft keyboard closes: focusing an
 * input makes Safari scroll the (overflow-hidden) shell to reveal it and it does not scroll
 * back. These helpers clear that stray offset without touching scale (no `user-scalable=no`).
 */

/** The bits of an element/window the reset reads and writes (plain objects work in tests). */
export interface ScrollableNode {
  scrollTop: number;
  scrollLeft: number;
  readonly parentElement: ScrollableNode | null;
}

export interface ScrollableWindow {
  scrollTo: (x: number, y: number) => void;
}

/**
 * Scroll the page to the origin and zero any displaced scroll offset on `anchor`'s ancestors
 * (root shell, drawer). The anchor's own scroll containers (the chat feed is a sibling, not an
 * ancestor) keep their position. Only displaced nodes are written.
 */
export function resetDisplacedScroll(anchor: ScrollableNode | null, win: ScrollableWindow): void {
  win.scrollTo(0, 0);
  for (let node = anchor?.parentElement ?? null; node; node = node.parentElement) {
    if (node.scrollTop !== 0) node.scrollTop = 0;
    if (node.scrollLeft !== 0) node.scrollLeft = 0;
  }
}
