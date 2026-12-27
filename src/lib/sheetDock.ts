/** Viewport width (px) from which a phase sheet docks to the right edge of the map stage. */
export const DESKTOP_SHEET_QUERY = '(min-width: 1280px)';

const SHEET_MAX_WIDTH_REM = 28;
const SHEET_WIDTH_FRACTION = 0.48;
const REM_PX = 16;

/** The docked sheet's width: 28rem, or 48% of the stage when that is narrower. */
export const SHEET_WIDTH_CLASS = 'xl:w-[min(28rem,48%)]';

/** Right padding equal to the docked sheet's width, so a bar under the sheet layer stays in reach. */
export const SHEET_GUTTER_CLASS = 'pr-[min(28rem,48%)]';

/** Width in px of the docked sheet over a stage `stageWidth` px wide. */
export function sheetWidthPx(stageWidth: number): number {
  return Math.min(SHEET_MAX_WIDTH_REM * REM_PX, stageWidth * SHEET_WIDTH_FRACTION);
}

/** Put on the mount a hub's dock content portals into (the strip's direct child). */
export const DOCK_SLOT_MARKER = { 'data-dock-slot': '' } as const;

/** Put on a dock's content root: while it renders nothing, the dock strip around it folds away. */
export const EMPTY_DOCK_MARKER = { 'data-empty-dock': '' } as const;

/**
 * The dock strip's class: hidden while the slot's content root is empty. The selector walks
 * direct children from marked elements only: a descendant `:has()` here made WebKit restyle the
 * strip on every tick of a dock that changes constantly, such as mining's, and slowed it about 4x.
 */
export const FOLDS_WHEN_EMPTY_CLASS = 'has-[>[data-dock-slot]>[data-empty-dock]:empty]:hidden';
