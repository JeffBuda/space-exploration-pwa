/** A remaining amount this small counts as zero, so the tick size cannot change when a timer ends. */
export const TIMER_EPSILON = 1e-6;

/** `remaining` minus `elapsed`, never below zero, with float residue snapped to zero. */
export function countDown(remaining: number, elapsed: number): number {
  const left = remaining - elapsed;
  return left <= TIMER_EPSILON ? 0 : left;
}
