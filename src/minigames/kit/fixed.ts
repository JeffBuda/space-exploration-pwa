/** Integer division and square root that every JavaScript engine computes the same way. */

/** `numerator / denominator` rounded to the nearest integer (halves go up), never negative zero. */
export function roundDiv(numerator: number, denominator: number): number {
  return Math.round(numerator / denominator) + 0;
}

/** `a * b / c` rounded to an integer; exact while `a * b` stays below 2^53. */
export function mulDiv(a: number, b: number, c: number): number {
  return roundDiv(a * b, c);
}

/** The largest integer whose square is at most `n`; 0 for any `n` below 1. */
export function isqrt(n: number): number {
  if (n < 1) return 0;
  const guess = Math.floor(Math.sqrt(n));
  if (guess * guess > n) return guess - 1;
  return (guess + 1) * (guess + 1) <= n ? guess + 1 : guess;
}
