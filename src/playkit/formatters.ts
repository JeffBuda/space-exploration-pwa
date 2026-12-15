/** Deterministic formatters (SPK-004): no locale or device dependence. */

export function formatCredits(credits: number): string {
  return `${formatCount(credits)} CR`;
}

export function formatDuration(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  if (minutes === 0) return `${total}s`;
  return remainder === 0 ? `${minutes}m` : `${minutes}m ${remainder}s`;
}

/** Whole number with comma grouping. A non-finite input counts as 0. */
export function formatCount(value: number): string {
  const whole = Number.isFinite(value) ? Math.trunc(value) : 0;
  const digits = BigInt(Math.abs(whole)).toString();
  let grouped = '';
  for (let end = digits.length; end > 0; end -= 3) {
    const chunk = digits.slice(Math.max(0, end - 3), end);
    grouped = grouped === '' ? chunk : `${chunk},${grouped}`;
  }
  return whole < 0 ? `-${grouped}` : grouped;
}
