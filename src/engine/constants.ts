/**
 * Central game constants and coordinate helpers for the Space Exploration PWA.
 *
 * These values are shared by the Star Map renderer, the anchored route
 * engine, and the Storybook demos. Keep this file free of React or DOM
 * dependencies so it can be used by pure logic tests as well.
 */

/** The only route slot the engine keeps: Set course and StarBot save/load all use it. */
export const SAVED_COURSE_SLOT_ID = 'saved-course';

/**
 * The one place to balance the tap-to-speed-up mechanic (`SpeedUpButton`,
 * `useTapCombo`, engine `tapCombo`, and the `TIME_SKIP_CLICK` skip size):
 * rapid taps raise the combo tier, each tap skips `floor(comboBase ** tier)`
 * seconds, the tier decays after `decayMs` without a tap, and `maxTier` caps it.
 */
export const TIME_SKIP_CONFIG = {
  comboBase: 1.35,
  decayMs: 800,
  maxTier: 20,
} as const;

export const GAME_CONSTANTS = {
  // ── Economy / energy ──────────────────────────────────────────────────
  ENERGY_PER_LY: 0.25,
  SECONDS_PER_LY: 60,
  PASSIVE_SOLAR_REGEN_PER_MIN: 1.0,
  INITIAL_CREDITS: 5000,
  INITIAL_ENERGY: 100,
  MAX_ENERGY: 100,

  // ── Frontier charting ────────────────────────────────────────────────
  FRONTIER_SCAN_ENERGY_COST: 5,

  // ── Exponential time-skip clicker (see TIME_SKIP_CONFIG above) ─────────
  CLICKER_COMBO_BASE: TIME_SKIP_CONFIG.comboBase,
  CLICKER_DECAY_MS: TIME_SKIP_CONFIG.decayMs,
  CLICKER_MAX_TIER: TIME_SKIP_CONFIG.maxTier,

  // ── Map viewport ─────────────────────────────────────────────────────
  /** Default manual zoom-out floor. The map lowers it when the known chart is too wide to fit at this zoom, so the player can always see every known system. */
  MIN_MAP_ZOOM: 0.01,
  /** Auto-fit never opens shallower than this, so a vast known region overflows the screen instead of crowding it. */
  MAP_FIT_MIN_ZOOM: 0.1,
  /** Deep enough to separate a planet's moons and read a starport's stock. */
  MAX_MAP_ZOOM: 10,
  /** Auto-fit never opens deeper than this, however small the known cluster is. */
  MAP_FIT_MAX_ZOOM: 3.0,
  /** One +/- tap or wheel notch multiplies (or divides) the zoom by this. */
  MAP_ZOOM_STEP: 1.25,
  PIXELS_PER_LY: 24,
  /**
   * Render only: how many times farther apart the map draws positions than their light-year
   * coordinates. Travel distance, time and energy read the coordinates (`travelLyFromMapLy`), never this.
   */
  MAP_RENDER_SPACING_SCALE: 5,
  MIN_TOUCH_TARGET_PX: 44,
  /** Glyph (font / marker / ring) scale is clamped to this band: zoom spreads stars apart but
   *  never inflates text or strokes, so labels stay crisp from the widest to the closest zoom. */
  MAP_GLYPH_MIN_SCALE: 0.9,
  MAP_GLYPH_MAX_SCALE: 1.2,
  /** Padding (CSS px) kept inside the viewport edges when auto-fitting the cluster. */
  FIT_VIEWPORT_PADDING_PX: 32,
} as const;

/**
 * Balance knobs for how far apart things sit on the star map. Distances here are map light-years
 * (the coordinates; the map draws them spread by `GAME_CONSTANTS.MAP_RENDER_SPACING_SCALE`); what a
 * trip costs is `travelLyFromMapLy(mapLy)`. A trip takes
 * `SECONDS_PER_LY` per travel LY, so with the current values a median hop is about 25 minutes
 * before any speed-up taps. Hops are capped at `MAX_EDGE_DISTANCE_LY` (64 min), so the longest
 * lanes all take the same time. A full tank must cover the longest contract tour, so raising
 * `MAP_LY_PER_TRAVEL_LY` (shorter trips) or `ENERGY_PER_LY` needs the endgame bot re-run.
 */
export const UNIVERSE_LAYOUT = {
  /** Closest two systems may sit in the original layout, in LY (the unscaled baseline). */
  BASE_SYSTEM_SPACING_LY: 2.8,
  /** How many times farther apart systems sit than the original layout. */
  SYSTEM_SPACING_SCALE: 20,
  /** How many times farther apart clusters sit than the original layout. */
  CLUSTER_DISTANCE_SCALE: 30,
  /** Original centroid distance from Sol, as a multiple of the baseline spacing: MIN plus up to SPAN. */
  CLUSTER_RING_FACTOR_MIN: 12,
  CLUSTER_RING_FACTOR_SPAN: 2.5,
  /**
   * Each cluster spaces its members by a seeded multiple of the base spacing, `MIN + SPAN * u^SKEW`
   * for a uniform roll `u`: most clusters stay tight and a few spread very wide.
   */
  CLUSTER_SPACING_MULTIPLIER_MIN: 1,
  CLUSTER_SPACING_MULTIPLIER_SPAN: 15,
  CLUSTER_SPACING_MULTIPLIER_SKEW: 8,
  /** Sol's own cluster is capped so its first neighbour stays inside Recon probe range. */
  SOL_CLUSTER_MAX_SPACING_MULTIPLIER: 3,
  /** Each system's distance from its cluster core is scaled by a seeded factor in [MIN, MAX]. */
  MEMBER_RADIUS_JITTER_MIN: 0.3,
  MEMBER_RADIUS_JITTER_MAX: 1.4,
  /** Map LY per LY of travel: one trip's distance, energy and duration are the map distance divided by this. */
  MAP_LY_PER_TRAVEL_LY: 5,
} as const;

/**
 * Balance knobs for orbit spacing inside a star system, in orbit-layout units. The original layout
 * used a fixed first ring and ring step; each gap is now scaled by `DISTANCE_SCALE` and a seeded
 * log-uniform factor, so the farthest gap is up to `GAP_SPREAD` times the closest.
 */
export const ORBIT_LAYOUT = {
  FIRST_PLANET_RADIUS: 60,
  PLANET_RING_STEP: 46,
  FIRST_MOON_RADIUS: 50,
  MOON_RING_STEP: 24,
  /** How many times farther apart orbits sit than the original layout. */
  DISTANCE_SCALE: 10,
  /** Ratio between the widest and the narrowest orbit gap a seed can roll. */
  GAP_SPREAD: 20,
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

/**
 * Longest span, in game seconds, one `TICK` may advance. It covers a throttled or frozen tab
 * that wakes without a visibility change (the offline resolver does not use `TICK`) and the
 * longest single wait a caller plans (energy from empty is 6,000 s); anything longer is capped.
 */
export const MAX_TICK_SECONDS = 24 * 60 * 60;

/** Percent (1–100 roll) of undock attempts from a spaceport that are gated by the undock password run. */
export const UNDOCK_GATE_TRIGGER_PERCENT = 50;

/** Energy drained (clamped at 0) when pirates breach an empty cargo hold. */
export const PIRATE_EMPTY_HOLD_ENERGY_PENALTY = 5;

/** Total number of Periodic Table elements required for Codex victory. */
export const TOTAL_CODEX_ELEMENTS = 118;

/** Canvas px for a map light-year coordinate, with the render-only spacing applied. */
export function lyToCanvasPx(lightYears: number): number {
  return lightYears * GAME_CONSTANTS.PIXELS_PER_LY * GAME_CONSTANTS.MAP_RENDER_SPACING_SCALE;
}

/** Trip distance, in LY, for a distance measured on the map. */
export function travelLyFromMapLy(mapLy: number): number {
  return mapLy / UNIVERSE_LAYOUT.MAP_LY_PER_TRAVEL_LY;
}

/** Maximum number of contracts a captain can hold at once (Job Board slots). */
export const MAX_ACTIVE_CONTRACTS = 4;

/** Maximum expired-contract notices retained in `GameState.recentExpiredContracts`. */
export const MAX_RECENT_EXPIRED_CONTRACTS = 10;

/** Seconds in one settled hour: the grid the hourly economy bills on. */
export const SECONDS_PER_HOUR = 3600;

/** Seconds between hourly ship-maintenance bills. */
export const MAINTENANCE_INTERVAL_SECONDS = 3600;

/** Whole credits billed for one hour of ship maintenance (see `financials.ts`). */
export const HOURLY_MAINTENANCE_COST_CR = 5;

/** Whole credits charged upfront per hour of warp transit (4× the moored maintenance rate). */
export const TRANSIT_EXPENSE_CR_PER_HOUR = HOURLY_MAINTENANCE_COST_CR * 4;

/** Fraction of `maxEnergy` below which post-launch reserves count as low in the transit confirmation. */
export const TRANSIT_LOW_ENERGY_RESERVE_FRACTION = 0.25;

/** Default negative balance that ends a run in bankruptcy. */
export const DEFAULT_BANKRUPTCY_CREDIT_LIMIT = -100;

/** Financial ledger entries kept in a save; older ones fall away but `totalCreditsEarned` never does. */
export const MAX_FINANCIAL_LEDGER_ENTRIES = 500;

/** Hard cap on concurrently active bank loans; a paid-off loan frees its slot at once. */
export const MAX_ACTIVE_LOANS = 5;

/** Deterministic loan offers published by each Spaceport bank. */
export const LOAN_OFFERS_PER_PORT = 3;

/** Loan principal tiers offered by every port bank, in whole credits. */
export const LOAN_PRINCIPAL_MIN_CREDITS = 100;
export const LOAN_PRINCIPAL_MAX_CREDITS = 1000;

/** Fixed loan terms, in hours; interest is simple over the whole term. */
export const LOAN_TERM_HOURS_OPTIONS: readonly number[] = [24, 72, 168];

/** Simple-interest rate over the full term (never per hour), as a fraction of principal. */
export const LOAN_INTEREST_RATE_MIN = 0.05;
export const LOAN_INTEREST_RATE_MAX = 0.25;

/** Fallback cargo value per unit when no port quotes a symbol (net-worth valuation). */
export const FALLBACK_STATIC_AVERAGE_CREDITS = 10;

/**
 * Balance knobs for mining colonies (see `colony.ts` and `hourlyEconomy.ts`). Every colony number
 * lives here. Establishment counts up from 0% through whole-percentage profit-share tiers; tier
 * `n` costs `FIRST_TIER_BUILD_SECONDS * TIER_BUILD_TIME_MULTIPLIER^(n - 1)` seconds. An active
 * colony pays `PAYOUT_ELEMENT_UNITS_PER_HOUR` units of an average-priced element, times its share,
 * every settled hour: at about 400 CR a unit that is ~16 CR an hour at 1% and ~80 CR at 5%,
 * against a 5 CR hourly maintenance bill and a 500 CR upfront cost.
 */
export const COLONY_CONSTANTS = {
  /** Credits charged upfront when colony establishment begins. */
  ESTABLISH_COST_CR: 500,
  /** Seconds of establishment needed to earn the first (1%) profit-share tier. */
  FIRST_TIER_BUILD_SECONDS: 600,
  /** Smallest profit-share tier a finished colony may lock in (percent). */
  MIN_PROFIT_SHARE_PCT: 1,
  /** Largest profit-share tier establishment can reach (percent). */
  MAX_PROFIT_SHARE_PCT: 25,
  /** Each additional +1% tier takes this multiple of the previous tier's build time. */
  TIER_BUILD_TIME_MULTIPLIER: 2,
  /** Element units one active colony yields per settled hour, before its profit share applies. */
  PAYOUT_ELEMENT_UNITS_PER_HOUR: 4,
} as const;
