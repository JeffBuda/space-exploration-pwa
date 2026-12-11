/**
 * Central game constants and coordinate helpers for the Space Exploration PWA.
 *
 * These values are shared by the Star Map renderer, the anchored route
 * engine, and the Storybook demos. Keep this file free of React or DOM
 * dependencies so it can be used by pure logic tests as well.
 */

/** The only route slot the engine keeps: Set course and StarBot save/load all use it. */
export const SAVED_COURSE_SLOT_ID = 'saved-course';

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

/** Fixed-step rate and log limits shared by every arcade minigame sim and its replay. */
export const MINIGAME = {
  STEPS_PER_SECOND: 60,
  MAX_LOG_EVENTS: 2048,
  MAX_INPUT_VALUES: 4,
  /** A finger cannot log faster than this; the contract's worst-case stream uses it. */
  MAX_INPUTS_PER_SECOND: 15,
  /** Attempt counters a save keeps (one per lane or body played); the least recently played are dropped first. */
  MAX_ATTEMPT_COUNTERS: 256,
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
