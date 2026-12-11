/** Orbital Planet Scanr: tap Scan until the planet reaches full resolution before the clock runs out. */
export const ORBITAL_PLANET_SCANR = {
  DURATION_SECONDS: 10,
  /** Scans needed to reach full resolution, by default. */
  TARGET_RESOLUTION_STEPS: 18,
  /** A scan sooner than this many steps after the last counted one is ignored; a seeded draw between these. */
  SCAN_GAP_STEPS: { MIN: 2, MAX: 5 },
  /** A d100 skip roll at or above this wins. */
  D100_SUCCESS_THRESHOLD: 50,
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
