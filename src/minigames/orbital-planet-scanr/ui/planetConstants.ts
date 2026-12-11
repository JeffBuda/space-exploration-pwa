/** What the planet picture is made of; the sim never reads these. */
export const PLANET = {
  /** Cells across the picture at the first scan and at full resolution. */
  GRID_CELLS: { MIN: 10, FULL: 256 },
  /** Ring systems a planet can have: 0 to this many. */
  MAX_RINGS: 3,
  /** Whole degrees a ring system may tilt either way. */
  MAX_RING_TILT_DEGREES: 34,
  PALETTE_COUNT: 5,
  BAND_COUNT: { MIN: 5, MAX: 11 },
  EDDY_COUNT: { MIN: 2, MAX: 3 },
} as const;
