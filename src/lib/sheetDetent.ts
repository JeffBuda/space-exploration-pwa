/** How much of a bottom sheet shows: its title and one button, or its details as well. */
export type SelectionDetent = 'peek' | 'expanded';

/** What a drag leaves behind: the sheet settles at a detent, or goes away. */
export type DetentAfterDrag = SelectionDetent | 'close';

/** Vertical travel (px) from which a pointer movement counts as a drag, not a tap. */
export const DETENT_DRAG_THRESHOLD_PX = 32;

/**
 * Where a bottom sheet settles after a vertical drag of `deltaY` px (down is positive). Up
 * expands; down folds an expanded sheet to its peek and closes a peek; a short drag changes nothing.
 */
export function nextDetentAfterDrag(detent: SelectionDetent, deltaY: number): DetentAfterDrag {
  if (deltaY <= -DETENT_DRAG_THRESHOLD_PX) return 'expanded';
  if (deltaY >= DETENT_DRAG_THRESHOLD_PX) return detent === 'expanded' ? 'peek' : 'close';
  return detent;
}

export function toggledDetent(detent: SelectionDetent): SelectionDetent {
  return detent === 'peek' ? 'expanded' : 'peek';
}
