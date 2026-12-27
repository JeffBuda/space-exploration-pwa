/**
 * Height (px) at the bottom of the map that the selection sheet hides at its peek, plus room for
 * the star's name under its glyph. A star lower than this would open under the sheet.
 */
export const MAP_SELECTION_PEEK_RESERVE_PX = 152;

/** Keeps a lifted star off the top edge of a map too short to clear the sheet. */
const REVEAL_TOP_MARGIN_PX = 24;

/**
 * The vertical pan (px, negative is up) that lifts a star at screen height `y` out from under the
 * selection sheet, or 0 when it is already clear. It never pushes the star off the top.
 */
export function revealOffset(
  y: number,
  viewportHeight: number,
  reservePx: number = MAP_SELECTION_PEEK_RESERVE_PX
): number {
  const clearBottom = viewportHeight - reservePx;
  if (y <= clearBottom) return 0;
  return Math.min(0, Math.max(clearBottom - y, REVEAL_TOP_MARGIN_PX - y));
}
