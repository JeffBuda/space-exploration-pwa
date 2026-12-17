import { describe, expect, it } from 'vitest';
import {
  clampDrawerHeight,
  clampSplitPercent,
  COMMAND_MAIN_MIN_PX,
  DRAWER_MAX_PX,
  DRAWER_MIN_PX,
  drawerHeightFromDrag,
  drawerMaxForPane,
  SIDE_PANE_MIN_PX,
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
    expect(clampSplitPercent(60.4)).toBe(60);
    expect(clampSplitPercent(Number.NaN)).toBe(DEFAULT_DESKTOP_PREFS.splitPercent);
  });

  it('maps pointer x to a percent of the container', () => {
    expect(splitPercentFromPointer(700, 100, 1000)).toBe(60);
    expect(splitPercentFromPointer(0, 0, 1000)).toBe(SPLIT_MIN_PERCENT);
    expect(splitPercentFromPointer(5, 0, 0)).toBe(DEFAULT_DESKTOP_PREFS.splitPercent);
  });

  it('keeps the side pane at its minimum width on narrow decks', () => {
    const width = 1280;
    const percent = splitPercentFromPointer(width, 0, width);
    expect(width - (percent / 100) * width).toBeGreaterThanOrEqual(SIDE_PANE_MIN_PX - width / 100);
  });

  it('clamps the drawer height to its bounds and to the room actually available', () => {
    expect(clampDrawerHeight(10)).toBe(DRAWER_MIN_PX);
    expect(clampDrawerHeight(5000)).toBe(DRAWER_MAX_PX);
    expect(clampDrawerHeight(300.4)).toBe(300);
    expect(clampDrawerHeight(500, 320)).toBe(320);
    expect(clampDrawerHeight(500, 10)).toBe(DRAWER_MIN_PX);
    expect(clampDrawerHeight(Number.NaN)).toBe(DEFAULT_DESKTOP_PREFS.drawerHeightPx);
  });

  it('grows the drawer when the gripper is dragged up and shrinks it when dragged down', () => {
    expect(drawerHeightFromDrag(280, 600, 540)).toBe(340);
    expect(drawerHeightFromDrag(280, 600, 660)).toBe(220);
    expect(drawerHeightFromDrag(280, 600, 0)).toBe(DRAWER_MAX_PX);
    expect(drawerHeightFromDrag(280, 600, 900)).toBe(DRAWER_MIN_PX);
    expect(drawerHeightFromDrag(280, 600, 400, 350)).toBe(350);
  });

  it('keeps the active screen above the console usable', () => {
    expect(drawerMaxForPane(700)).toBe(700 - COMMAND_MAIN_MIN_PX);
    expect(drawerMaxForPane(2000)).toBe(DRAWER_MAX_PX);
    expect(drawerMaxForPane(100)).toBe(DRAWER_MIN_PX);
  });

  it('parses stored prefs tolerantly', () => {
    expect(parseDesktopPrefs(null)).toEqual(DEFAULT_DESKTOP_PREFS);
    expect(parseDesktopPrefs('not json')).toEqual(DEFAULT_DESKTOP_PREFS);
    expect(
      parseDesktopPrefs(
        '{"splitPercent":99,"density":"dense","drawerHeightPx":9999,"starbotHeightPx":50}'
      )
    ).toEqual({
      splitPercent: SPLIT_MAX_PERCENT,
      density: 'dense',
      drawerHeightPx: DRAWER_MAX_PX,
      starbotHeightPx: DRAWER_MIN_PX,
    });
    expect(parseDesktopPrefs('{"splitPercent":"x","density":"huge"}')).toEqual(
      DEFAULT_DESKTOP_PREFS
    );
  });
});
