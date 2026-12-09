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
