/** Deterministic formatters (SPK-004): no locale or device dependence. */

export function formatCredits(credits: number): string {
  return groupCommas(Math.floor(credits)) + ' CR';
}

export function formatDuration(seconds: number): string {
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  if (minutes === 0) return `${total}s`;
  return remainder === 0 ? `${minutes}m` : `${minutes}m ${remainder}s`;
}

export function formatCount(value: number): string {
  return groupCommas(Math.floor(value));
}

function groupCommas(value: number): string {
  const digits = String(value < 0 ? -value : value);
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return value < 0 ? `-${out}` : out;
}
