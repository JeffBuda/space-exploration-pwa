/** Orbital Planet Scanr: tap Scan until the planet reaches full resolution before the clock runs out. */
export const ORBITAL_PLANET_SCANR = {
  DURATION_SECONDS: { MIN: 5, MAX: 20, DEFAULT: 10 },
  /** Scans needed to reach full resolution, by default. */
  TARGET_RESOLUTION_STEPS: 18,
  /** A scan sooner than this many steps after the last counted one is ignored; a seeded draw between these. */
  SCAN_GAP_STEPS: { MIN: 2, MAX: 5 },
  /** A d100 skip roll at or above this wins. */
  D100_SUCCESS_THRESHOLD: 50,
} as const;
