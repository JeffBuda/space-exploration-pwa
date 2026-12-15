/**
 * The one display-number formatter for player-facing text: locale grouping and
 * decimal separators via `Intl`, and whole numbers never show a fraction.
 * Engine/playkit keep their own deterministic formatters for state and replies;
 * everything the player reads in the UI, HUD, logs and away report goes here.
 */
export interface FormatNumberOptions {
  /** Fraction digits to keep (rounded by `Intl`); default 0. */
  readonly maximumFractionDigits?: number;
  readonly minimumFractionDigits?: number;
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** A number with intentional decimals (distances, ratios), grouped per locale. */
export function formatDisplayNumber(value: number, options: FormatNumberOptions = {}): string {
  const maximumFractionDigits = options.maximumFractionDigits ?? 0;
  return finiteOrZero(value).toLocaleString(undefined, {
    minimumFractionDigits: options.minimumFractionDigits ?? maximumFractionDigits,
    maximumFractionDigits,
  });
}

/**
 * A whole number: the value floored before grouping, so credits, energy and
 * counts never read as a fraction (and a balance never rounds up to credits
 * the player cannot spend). A non-finite input reads as `0`.
 */
export function formatWholeNumber(value: number): string {
  return formatDisplayNumber(Math.floor(finiteOrZero(value)));
}

/**
 * A whole number that promises enough (energy still needed): rounded up, then
 * grouped. The engine keeps the exact fraction; only the display rounds.
 */
export function formatWholeNumberCeil(value: number): string {
  return formatDisplayNumber(Math.max(0, Math.ceil(finiteOrZero(value) - 1e-9)));
}
