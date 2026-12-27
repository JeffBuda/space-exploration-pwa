/** Screen px at the foot of the map that the selection sheet covers at its peek, plus a margin. */
export const MAP_SELECTION_PEEK_RESERVE_PX = 140;

/**
 * The vertical pan (screen px, negative is up) that lifts a star at screen height `starY` out
 * from under the peeking selection sheet, or 0 when it is already clear of it.
 */
export function revealOffset(
  starY: number,
  viewportHeight: number,
  reserve: number = MAP_SELECTION_PEEK_RESERVE_PX
): number {
  const clearBottom = viewportHeight - reserve;
  return starY > clearBottom ? clearBottom - starY : 0;
}
