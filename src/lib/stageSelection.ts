import { selectedSystemId, systemSelection, type MapSelection } from '@/lib/mapSelection';
import type { SelectionDescribeOptions, SelectionSheetView } from '@/lib/selectionSheetView';

export type DescribeSelection = (
  selection: MapSelection,
  options: SelectionDescribeOptions
) => SelectionSheetView | null;

export interface StageSelectionInput {
  readonly describe: DescribeSelection;
  readonly selection: MapSelection | null;
  /** Desktop: the star under the pointer or keyboard focus. */
  readonly hoveredId: string | null;
  readonly desktop: boolean;
  /** A sheet covers or holds the map: nothing is drawn over it. */
  readonly mapInert: boolean;
}

export interface StageSelectionViews {
  /** A phone's bottom sheet for the selection. */
  readonly phone: SelectionSheetView | null;
  /** Desktop: the pinned card for the selection. */
  readonly pinned: SelectionSheetView | null;
  /** Desktop: a read-only preview of the hovered star, unless it is the selected one. */
  readonly hovered: SelectionSheetView | null;
}

/** Which sheets to draw over the map for the current selection and pointer. */
export function stageSelectionViews(input: StageSelectionInput): StageSelectionViews {
  const { describe, selection, hoveredId, desktop, mapInert } = input;
  const pinned = desktop && selection ? describe(selection, { desktop: true }) : null;
  const hovered =
    desktop && hoveredId !== null && hoveredId !== selectedSystemId(selection)
      ? describe(systemSelection(hoveredId), { preview: true, desktop: true })
      : null;
  return {
    phone: !desktop && !mapInert && selection ? describe(selection, {}) : null,
    pinned,
    hovered,
  };
}
