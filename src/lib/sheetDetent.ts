/** How tall the selection sheet is: just its title and button, or with its details. */
export type SelectionDetent = 'peek' | 'expanded';

/** What a drag leaves behind: a detent, or the sheet dismissed. */
export type DetentOutcome = SelectionDetent | 'closed';

/** Vertical travel (px) that counts as a drag rather than a tap or a wobble. */
export const DETENT_DRAG_THRESHOLD_PX = 32;

/**
 * Where a vertical drag of `dy` px (negative is up) leaves the sheet: up opens it, down folds it,
 * and a downward drag from the peek closes it. Shorter drags change nothing.
 */
export function nextDetentAfterDrag(detent: SelectionDetent, dy: number): DetentOutcome {
  if (dy <= -DETENT_DRAG_THRESHOLD_PX) return 'expanded';
  if (dy >= DETENT_DRAG_THRESHOLD_PX) return detent === 'expanded' ? 'peek' : 'closed';
  return detent;
}
