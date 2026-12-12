/** Fixed-step time accounting for the minigame runner (pure; the caller owns the clock). */

export interface FixedStepClock {
  readonly stepMs: number;
  /** Longest frame gap that counts; a longer one (a stalled tab) is clamped, not caught up. */
  readonly maxFrameMs: number;
}

export interface FixedStepResult {
  readonly steps: number;
  /** Time carried to the next frame; always less than one step. */
  readonly carryMs: number;
}

/** How many whole fixed steps `frameMs` buys on top of `carryMs`. */
export function advanceFixedSteps(
  clock: FixedStepClock,
  carryMs: number,
  frameMs: number
): FixedStepResult {
  const counted = Math.min(Math.max(0, frameMs), clock.maxFrameMs);
  const total = carryMs + counted;
  const steps = Math.floor(total / clock.stepMs);
  return { steps, carryMs: total - steps * clock.stepMs };
}
