import { describe, expect, it } from 'vitest';
import {
  clampSplitPercent,
  COMMAND_PANE_MIN_PX,
  DEFAULT_DESKTOP_PREFS,
  parseDesktopPrefs,
  SPLIT_MAX_PERCENT,
  SPLIT_MIN_PERCENT,
  splitPercentFromPointer,
} from './desktopPrefs';

describe('desktopPrefs', () => {
  it('clamps and rounds the split percentage', () => {
    expect(clampSplitPercent(5)).toBe(SPLIT_MIN_PERCENT);
    expect(clampSplitPercent(99)).toBe(SPLIT_MAX_PERCENT);
    expect(clampSplitPercent(50.4)).toBe(50);
    expect(clampSplitPercent(Number.NaN)).toBe(DEFAULT_DESKTOP_PREFS.splitPercent);
  });

  it('maps pointer x to a percent of the container', () => {
    expect(splitPercentFromPointer(700, 100, 1000)).toBe(60);
    expect(splitPercentFromPointer(0, 0, 1000)).toBe(SPLIT_MIN_PERCENT);
    expect(splitPercentFromPointer(5, 0, 0)).toBe(DEFAULT_DESKTOP_PREFS.splitPercent);
  });

  it('keeps the command pane at its minimum width on narrow decks', () => {
    const width = 1280;
    const percent = splitPercentFromPointer(width, 0, width);
    expect(width - (percent / 100) * width).toBeGreaterThanOrEqual(
      COMMAND_PANE_MIN_PX - width / 100
    );
  });

  it('parses stored prefs tolerantly', () => {
    expect(parseDesktopPrefs(null)).toEqual(DEFAULT_DESKTOP_PREFS);
    expect(parseDesktopPrefs('not json')).toEqual(DEFAULT_DESKTOP_PREFS);
    expect(parseDesktopPrefs('{"splitPercent":90,"density":"dense"}')).toEqual({
      splitPercent: SPLIT_MAX_PERCENT,
      density: 'dense',
    });
    expect(parseDesktopPrefs('{"splitPercent":"x","density":"huge"}')).toEqual(
      DEFAULT_DESKTOP_PREFS
    );
  });
});
