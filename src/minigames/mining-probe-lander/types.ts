/** Leaf types for the Mining Probe Lander minigame. Lengths are milli-units, speeds mm/s. */

/** A flat, safe landing strip: `y` is the surface height, `x1 < x2`. */
export interface LanderPad {
  readonly x1: number;
  readonly x2: number;
  readonly y: number;
}

/** Decoration only; the sim never reads it. */
export interface LanderStar {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly alpha: number;
}

/** One approach: terrain, pads, gravity and the survivable touchdown speeds. */
export interface LanderConfig {
  /** Surface height at each of the `SEGMENTS + 1` terrain points, spaced evenly across the world. */
  readonly terrain: readonly number[];
  readonly pads: readonly LanderPad[];
  /** Speed gained downward each step. */
  readonly gravityStep: number;
  /** Fixed steps the flight window stays open. */
  readonly flightSteps: number;
  /** Thrust reserve at release, in thousandths of a percent. */
  readonly fuelFull: number;
  /** Main thruster speed gained per step. */
  readonly mainAccelStep: number;
  /** Side thruster speed gained per step. */
  readonly sideAccelStep: number;
  /** Fuel burned per step with the main thruster firing. */
  readonly mainBurnStep: number;
  /** Fuel burned per step with a side thruster firing. */
  readonly sideBurnStep: number;
  /** How far the feet may overhang a pad edge and still count as on it. */
  readonly padEdgeTolerance: number;
  readonly safeMaxVy: number;
  readonly safeMaxVx: number;
  readonly startX: number;
  readonly startVx: number;
  readonly startVy: number;
  readonly stars: readonly LanderStar[];
}

export type LanderMode =
  | 'FLYING'
  | 'LANDED'
  | 'CRASHED_IMPACT'
  | 'CRASHED_DRIFT'
  | 'CRASHED_IMPACT_DRIFT'
  | 'CRASHED_UNEVEN'
  | 'CRASHED_OUT_OF_RANGE'
  | 'TIMED_OUT';

/** The thrusters held right now: 1 while firing. */
export interface LanderThrust {
  readonly left: number;
  readonly right: number;
  readonly up: number;
}

export interface LanderSimState extends LanderThrust {
  readonly mode: LanderMode;
  /** Fixed steps run so far. */
  readonly step: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** Thrust reserve in thousandths of a percent. */
  readonly fuel: number;
}

/** What the UI logs when a thruster is pressed or released: the full set of held thrusters. */
export type LanderInput = LanderThrust;

export type LanderBodyKind = 'planet' | 'moon';
export type LanderSafety = 'Safe' | 'Unsafe';

/** What makes one body's approach harder than another's; carried in the attempt's key. */
export interface LanderProfile {
  readonly kind: LanderBodyKind;
  readonly safety: LanderSafety;
}
