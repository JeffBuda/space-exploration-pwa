import { GAME_CONSTANTS } from './constants';

/** Tap streak of one clicker button: its tier and when the last tap landed. */
export interface TapCombo {
  readonly tier: number;
  readonly lastTapAtMs: number | null;
}

export const NO_COMBO: TapCombo = { tier: 0, lastTapAtMs: null };

/** A whole tier from 0 to the cap. A non-number counts as 0. */
export function clampComboTier(tier: number): number {
  if (Number.isNaN(tier)) return 0;
  return Math.min(Math.max(Math.trunc(tier), 0), GAME_CONSTANTS.CLICKER_MAX_TIER);
}

/** Seconds of game time one tap skips at `tier`. */
export function skipSecondsForTier(tier: number): number {
  return Math.floor(GAME_CONSTANTS.CLICKER_COMBO_BASE ** clampComboTier(tier));
}

/** The streak after a tap at `atMs`: it grows one tier unless the pause since the last tap was too long. */
export function registerTap(combo: TapCombo, atMs: number): TapCombo {
  const continues =
    combo.lastTapAtMs !== null && atMs - combo.lastTapAtMs <= GAME_CONSTANTS.CLICKER_DECAY_MS;
  return { tier: continues ? clampComboTier(combo.tier + 1) : 0, lastTapAtMs: atMs };
}
