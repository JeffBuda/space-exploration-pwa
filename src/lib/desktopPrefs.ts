/** Desktop-only UX preferences (layout only — never game state). */
export type DesktopDensity = 'compact' | 'dense';

export interface DesktopPrefs {
  /** Share of the deck width given to the Star Map pane, in percent. */
  readonly splitPercent: number;
  readonly density: DesktopDensity;
}

export const SPLIT_MIN_PERCENT = 35;
export const SPLIT_MAX_PERCENT = 75;
/** Matches the original 7/12 map column of the command deck. */
export const DEFAULT_DESKTOP_PREFS: DesktopPrefs = { splitPercent: 58, density: 'compact' };
export const DESKTOP_PREFS_STORAGE_KEY = 'space-exploration:desktop-prefs';
/** Keyboard step for the split divider and the settings stepper, in percent. */
export const SPLIT_STEP_PERCENT = 2;
/** The command column never gets narrower than this, whatever the percentage says. */
export const COMMAND_PANE_MIN_PX = 360;

export function clampSplitPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DESKTOP_PREFS.splitPercent;
  return Math.min(SPLIT_MAX_PERCENT, Math.max(SPLIT_MIN_PERCENT, Math.round(value)));
}

/** Percent of `width` at pixel offset `x`, clamped; also keeps the command pane >= its min width. */
export function splitPercentFromPointer(x: number, left: number, width: number): number {
  if (width <= 0) return DEFAULT_DESKTOP_PREFS.splitPercent;
  const maxByCommandPane = ((width - COMMAND_PANE_MIN_PX) / width) * 100;
  const raw = ((x - left) / width) * 100;
  return clampSplitPercent(Math.min(raw, Math.max(SPLIT_MIN_PERCENT, maxByCommandPane)));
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
    };
  } catch {
    return DEFAULT_DESKTOP_PREFS;
  }
}
