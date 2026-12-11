/** Viewport heights the app-shell sizing reads (plain values work in tests). */
export interface ViewportHeights {
  innerHeight: number;
  visualHeight: number | null;
  visualScale: number;
}

/**
 * The CSS pixel height the app shell should occupy right now.
 *
 * The visual viewport height when there is one (it tracks the iOS keyboard and
 * Safari's browser chrome, like `dvh` intends to) — except while pinch-zoomed,
 * where it is scaled and the layout height is the truthful one. Falls back to
 * `window.innerHeight` when there is no visual viewport or it reports nothing.
 */
export function resolveAppHeightPx({
  innerHeight,
  visualHeight,
  visualScale,
}: ViewportHeights): number {
  if (visualHeight !== null && visualHeight > 0 && visualScale <= 1) {
    return Math.round(visualHeight);
  }
  return innerHeight;
}
