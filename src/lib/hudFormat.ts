import { formatWholeNumber, formatWholeNumberCeil } from './formatNumber';

/** Thousands-grouped display of a whole HUD number, in the player's locale (e.g. `12,500`). */
export function formatHudNumber(value: number): string {
  return formatWholeNumber(value);
}

/**
 * Display value for an energy amount the player still needs (route shortfall).
 * Rounds UP so "need 6.97" reads "7": never promises that a lower number would do.
 * The engine keeps the exact fraction; only the display rounds.
 */
export function formatEnergyNeeded(value: number): string {
  return formatWholeNumberCeil(value);
}
