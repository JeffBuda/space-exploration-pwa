/**
 * Central game constants and coordinate helpers for the Space Exploration PWA.
 *
 * These values are shared by the Star Map renderer, the anchored route
 * engine, and the Storybook demos. Keep this file free of React or DOM
 * dependencies so it can be used by pure logic tests as well.
 */

export const GAME_CONSTANTS = {
  // ── Economy / energy ──────────────────────────────────────────────────
  ENERGY_PER_LY: 1,
  SECONDS_PER_LY: 60,
  PASSIVE_SOLAR_REGEN_PER_MIN: 1.0,
  INITIAL_CREDITS: 100,
  INITIAL_ENERGY: 100,
  MAX_ENERGY: 100,

  // ── Orbital body scan ────────────────────────────────────────────────
  /** Seconds to scan a celestial body from orbit (before time-skip taps). */
  BODY_SCAN_DURATION_SECONDS: 30,

  // ── Frontier charting ────────────────────────────────────────────────
  FRONTIER_SCAN_ENERGY_COST: 5,

  // ── Exponential time-skip clicker ────────────────────────────────────
  CLICKER_COMBO_BASE: 1.35,
  CLICKER_DECAY_MS: 800,
  CLICKER_MAX_TIER: 20,

  // ── Map viewport ─────────────────────────────────────────────────────
  MIN_MAP_ZOOM: 0.1,
  MAX_MAP_ZOOM: 3.0,
  PIXELS_PER_LY: 24,
  MIN_TOUCH_TARGET_PX: 44,
  PAN_PADDING_PX: 160,
  /** Glyph (font / marker / ring) scale is clamped to this band: zoom spreads stars apart but
   *  never inflates text or strokes, so labels stay crisp from the widest to the closest zoom. */
  MAP_GLYPH_MIN_SCALE: 0.9,
  MAP_GLYPH_MAX_SCALE: 1.2,
  /** Padding (CSS px) kept inside the viewport edges when auto-fitting the cluster. */
  FIT_VIEWPORT_PADDING_PX: 32,
} as const;

/**
 * Signal Jammer pirate encounter. The player tunes a jammer to the pirates' carrier wave:
 * both axes within `TOLERANCE` (a fraction of the carrier value) before `DURATION_SECONDS`
 * run out evades the ambush; running out of time hands the pirates the toll.
 * Each axis has a slider range (MIN..MAX in STEP) and a narrower range the carrier is drawn
 * from, so a match is always reachable on the slider.
 */
export const SIGNAL_JAMMER = {
  DURATION_SECONDS: 10,
  /** Each axis must land within this percentage of the carrier. */
  TOLERANCE_PERCENT: 10,
  /** A d100 skip roll at or above this evades; below it the pirates breach. */
  D100_SUCCESS_THRESHOLD: 50,
  FREQUENCY_HZ: { MIN: 1, MAX: 7, STEP: 0.1, TARGET_MIN: 1.5, TARGET_MAX: 6.5 },
  PERIOD_MS: { MIN: 200, MAX: 1300, STEP: 25, TARGET_MIN: 250, TARGET_MAX: 1250 },
} as const;

/** Fixed-step rate and log limits shared by every arcade minigame sim and its replay. */
export const MINIGAME = {
  STEPS_PER_SECOND: 60,
  MAX_LOG_EVENTS: 2048,
  MAX_INPUT_VALUES: 4,
  /** A finger cannot log faster than this; the contract's worst-case stream uses it. */
  MAX_INPUTS_PER_SECOND: 15,
} as const;

/**
 * Mining Probe Lander. The sim is all integers: positions in milli-units (1/1000 of a world
 * unit, world 400 x 500), speeds in mm/s, fuel in thousandths of a percent. Per-step values
 * are the m/s figures divided by `MINIGAME.STEPS_PER_SECOND` and rounded once, here.
 */
export const LANDER = {
  MAX_STEPS: 7200,
  SEGMENTS: 20,
  WORLD_WIDTH: 400_000,
  WORLD_HEIGHT: 500_000,
  /** World units a probe covers per metre of travel (display scale of the original prototype). */
  UNITS_PER_METER: 2.2,
  PROBE_HALF_WIDTH: 14_000,
  PROBE_FOOT_OFFSET: 14_000,
  PAD_EDGE_TOLERANCE: 3000,
  CEILING_Y: -30_000,
  START_Y: 55_000,
  START_VY: 1500,
  START_VX: 7500,
  FUEL_FULL: 100_000,
  /** Speed gained per step: main thruster against gravity, and the side thrusters. */
  MAIN_ACCEL_STEP: 187,
  SIDE_ACCEL_STEP: 107,
  MAIN_BURN_STEP: 158,
  SIDE_BURN_STEP: 63,
  /** Vertical speed (mm/s) above which the telemetry shows a caution. */
  CAUTION_VY: 12_000,
  /** Energy lost when a landing fails; bigger on an Unsafe body. */
  FAILURE_ENERGY_COST: { Safe: 5, Unsafe: 10 },
  /** An assist roll at or above this lands the probe. */
  D100_SUCCESS_THRESHOLD: 50,
} as const;

/** Milliseconds between `TICK` actions: idle screens and timed progress bars. */
export const TICK_CADENCE_MS = {
  IDLE: 1000,
  TIMED: 250,
} as const;

/** Energy drained (clamped at 0) when pirates breach an empty cargo hold. */
export const PIRATE_EMPTY_HOLD_ENERGY_PENALTY = 5;

/** Total number of Periodic Table elements required for Codex victory. */
export const TOTAL_CODEX_ELEMENTS = 118;

/** Convert light-years to canvas pixels at the canonical map scale. */
export function lyToCanvasPx(lightYears: number): number {
  return lightYears * GAME_CONSTANTS.PIXELS_PER_LY;
}

/** Maximum number of contracts a captain can hold at once (Job Board slots). */
export const MAX_ACTIVE_CONTRACTS = 4;

/** Maximum expired-contract notices retained in `GameState.recentExpiredContracts`. */
export const MAX_RECENT_EXPIRED_CONTRACTS = 10;
