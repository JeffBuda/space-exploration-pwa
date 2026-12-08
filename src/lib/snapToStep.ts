/** Decimal places in `step` (0.1 → 1, 25 → 0), so rounding does not leave float residue. */
function decimalsOf(step: number): number {
  const match = /\.(\d+)$/.exec(String(step));
  return match ? match[1].length : 0;
}

/**
 * `value` clamped to `[min, max]` and rounded to the nearest `step` above `min`.
 * A non-finite value falls back to `min`.
 */
export function snapToStep(value: number, min: number, max: number, step: number): number {
  const finite = Number.isFinite(value) ? value : min;
  const clamped = Math.min(max, Math.max(min, finite));
  const snapped = min + Math.round((clamped - min) / step) * step;
  return Number(Math.min(max, snapped).toFixed(decimalsOf(step)));
}
