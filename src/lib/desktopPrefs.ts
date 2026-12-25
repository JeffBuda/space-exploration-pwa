/** Desktop-only UX preferences (layout only — never game state). */
import { withStorageNamespace } from '@/lib/storageNamespace';

export type DesktopDensity = 'compact' | 'dense';

export interface DesktopPrefs {
  /** Share of the deck width given to the stage (active screen + tab rail), in percent. */
  readonly splitPercent: number;
  readonly density: DesktopDensity;
  /** Height of the tab-rail sheet that opens over the stage, in CSS px. */
  readonly drawerHeightPx: number;
  /** Height of the StarBot pane under the Log in the side pane, in CSS px. */
  readonly starbotHeightPx: number;
}

export const SPLIT_MIN_PERCENT = 50;
export const SPLIT_MAX_PERCENT = 85;
export const DEFAULT_DESKTOP_PREFS: DesktopPrefs = {
  splitPercent: 76,
  density: 'compact',
  drawerHeightPx: 520,
  starbotHeightPx: 480,
};
export const DESKTOP_PREFS_STORAGE_KEY = withStorageNamespace('space-exploration:desktop-prefs-v2');
/** Keyboard step for the split divider and the settings stepper, in percent. */
export const SPLIT_STEP_PERCENT = 2;
/** The Log/StarBot side pane never gets narrower than this, whatever the percentage says. */
export const SIDE_PANE_MIN_PX = 320;

/** Resizable pane height bounds: a sliver of panel up to a tall inspection view. */
export const DRAWER_MIN_PX = 120;
export const DRAWER_MAX_PX = 640;
/** Keyboard step for the height gripper, in px (Shift multiplies it). */
export const DRAWER_STEP_PX = 24;
/** The space above a resizable pane (screen, help bar, action dock, or the Log) keeps at least this much height. */
export const COMMAND_MAIN_MIN_PX = 220;

export function clampSplitPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DESKTOP_PREFS.splitPercent;
  return Math.min(SPLIT_MAX_PERCENT, Math.max(SPLIT_MIN_PERCENT, Math.round(value)));
}

/** Percent of `width` at pixel offset `x`, clamped; also keeps the side pane >= its min width. */
export function splitPercentFromPointer(x: number, left: number, width: number): number {
  if (width <= 0) return DEFAULT_DESKTOP_PREFS.splitPercent;
  const maxBySidePane = ((width - SIDE_PANE_MIN_PX) / width) * 100;
  const raw = ((x - left) / width) * 100;
  return clampSplitPercent(Math.min(raw, Math.max(SPLIT_MIN_PERCENT, maxBySidePane)));
}

/** Clamp a drawer height to its bounds; `maxPx` (the room actually available) tightens the ceiling. */
export function clampDrawerHeight(value: number, maxPx: number = DRAWER_MAX_PX): number {
  if (!Number.isFinite(value)) return DEFAULT_DESKTOP_PREFS.drawerHeightPx;
  const ceiling = Math.max(DRAWER_MIN_PX, Math.min(DRAWER_MAX_PX, maxPx));
  return Math.min(ceiling, Math.max(DRAWER_MIN_PX, Math.round(value)));
}

/** Largest drawer height that still leaves the active screen `COMMAND_MAIN_MIN_PX` above it. */
export function drawerMaxForPane(paneHeightPx: number): number {
  return Math.min(DRAWER_MAX_PX, Math.max(DRAWER_MIN_PX, paneHeightPx - COMMAND_MAIN_MIN_PX));
}

/** Dragging the gripper up (smaller clientY) grows the drawer by the same number of pixels. */
export function drawerHeightFromDrag(
  startHeight: number,
  startY: number,
  currentY: number,
  maxPx: number = DRAWER_MAX_PX
): number {
  return clampDrawerHeight(startHeight + (startY - currentY), maxPx);
}

/** Tolerant parser: anything malformed falls back to the defaults field by field. */
export function parseDesktopPrefs(raw: string | null): DesktopPrefs {
  if (!raw) return DEFAULT_DESKTOP_PREFS;
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof DesktopPrefs, unknown>>;
    return {
      splitPercent:
        typeof data.splitPercent === 'number'
          ? clampSplitPercent(data.splitPercent)
          : DEFAULT_DESKTOP_PREFS.splitPercent,
      density: data.density === 'dense' ? 'dense' : 'compact',
      drawerHeightPx:
        typeof data.drawerHeightPx === 'number'
          ? clampDrawerHeight(data.drawerHeightPx)
          : DEFAULT_DESKTOP_PREFS.drawerHeightPx,
      starbotHeightPx:
        typeof data.starbotHeightPx === 'number'
          ? clampDrawerHeight(data.starbotHeightPx)
          : DEFAULT_DESKTOP_PREFS.starbotHeightPx,
    };
  } catch {
    return DEFAULT_DESKTOP_PREFS;
  }
}
