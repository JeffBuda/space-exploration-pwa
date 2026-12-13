/**
 * Mining Probe Lander. The sim is all integers: positions in milli-units (1/1000 of a world
 * unit, world 400 x 500), speeds in mm/s, fuel in thousandths of a percent. Per-step values
 * are the m/s figures divided by the engine `MINIGAME.STEPS_PER_SECOND` and rounded once, here.
 */
export const LANDER = {
  /** The flight ceiling in seconds; a run ends when it closes without a touchdown. */
  FLIGHT_SECONDS: { MIN: 60, MAX: 135, DEFAULT: 120 },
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
