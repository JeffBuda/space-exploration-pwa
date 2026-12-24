/**
 * The accidental-tap rule for action docks. After a clicker tap, the dock's CTAs ignore taps
 * until `settleMs` has passed, so a rapid-tap rhythm cannot land on the next screen's button.
 * Pure: callers pass the clock.
 */

/** Milliseconds until CTAs accept taps again (0 when open), never more than `settleMs`. */
export function settleRemainingMs(
  lastClickerTapMs: number | null,
  nowMs: number,
  settleMs: number
): number {
  if (lastClickerTapMs === null) return 0;
  const elapsedMs = nowMs - lastClickerTapMs;
  return Math.min(settleMs, Math.max(0, settleMs - elapsedMs));
}

export interface CtaTapVerdict {
  readonly allowed: boolean;
  /** The Debug-log line for this tap: the CTA, the verdict, and the time since the last clicker tap. */
  readonly text: string;
}

export function judgeCtaTap(
  ctaLabel: string,
  lastClickerTapMs: number | null,
  nowMs: number,
  settleMs: number
): CtaTapVerdict {
  const allowed = settleRemainingMs(lastClickerTapMs, nowMs, settleMs) === 0;
  const since =
    lastClickerTapMs === null
      ? 'no clicker tap yet'
      : `${String(nowMs - lastClickerTapMs)}ms after clicker tap`;
  const verdict = allowed ? 'allowed' : 'blocked';
  return { allowed, text: `CTA "${ctaLabel}" ${verdict}: ${since} (settle ${String(settleMs)}ms)` };
}
