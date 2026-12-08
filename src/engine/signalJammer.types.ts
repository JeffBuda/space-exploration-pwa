/** Leaf types for the Signal Jammer pirate encounter (no imports, so every layer may use them). */

/** The hostile carrier the player has to match. */
export interface EnemyWaveSpec {
  readonly frequencyHz: number;
  readonly periodMs: number;
}

/** The player's jammer; `engaged` stays false (a flat line) until the first adjustment. */
export interface JammerTuning extends EnemyWaveSpec {
  readonly engaged: boolean;
}

/** One deterministic d100 skip roll. `roll` is 1..100 inclusive. */
export interface D100SkipRoll {
  readonly roll: number;
  readonly threshold: number;
  readonly succeeded: boolean;
}

/** The live Signal Jammer round of a PIRATE_ENCOUNTER. */
export interface JammerRound {
  readonly wave: EnemyWaveSpec;
  readonly tuning: JammerTuning;
  readonly remainingSeconds: number;
}

/** Everything the engine tracks about pirate ambushes. */
export interface PirateAmbushState {
  /** Ambushes triggered this run; keys the seeded wave and d100 roll so each ambush differs. */
  readonly ambushCount: number;
  /** The live round; null outside an ambush (and recreated on demand if a save lacks it). */
  readonly jammer: JammerRound | null;
  /** The d100 roll of the latest accepted skip; cleared when the next ambush starts. */
  readonly lastRoll: D100SkipRoll | null;
}

/** Which axes of the jammer currently sit within tolerance of the carrier. */
export interface JammerLocks {
  readonly frequency: boolean;
  readonly period: boolean;
}
