import type { CargoSnagElement } from './types';

/** Cargo Snag: a 5 by 5 grid of cargo bays. Open three bays of one element to lock it in before the scan window closes. */
export const CARGO_SNAG = {
  CARD_COUNT: 25,
  ELEMENT_COUNT: 8,
  MATCH_REQUIRED: 3,
  /** How long a wrong pick stays lit, in tenths of a second (3 is 0.3 s at 60 steps per second). */
  MISMATCH_HIGHLIGHT_TENTHS: { MIN: 1, MAX: 10, DEFAULT: 3 },
  /** Seconds a Scanner Surge adds, in tenths (25 is 2.5 s at 60 steps per second). */
  SURGE_BONUS_TENTHS: { MIN: 10, MAX: 50, DEFAULT: 25 },
  TIME_LIMIT_SECONDS: { MIN: 8, MAX: 30, DEFAULT: 15 },
  TRIPLETS: { MIN: 1, MAX: 3, DEFAULT: 1 },
  D100_SUCCESS_THRESHOLD: 50,
} as const;

export const CARGO_SNAG_ELEMENTS: readonly CargoSnagElement[] = [
  { symbol: 'H', name: 'Hydrogen', rarity: 'COMMON' },
  { symbol: 'He', name: 'Helium', rarity: 'COMMON' },
  { symbol: 'K', name: 'Potassium', rarity: 'COMMON' },
  { symbol: 'Fe', name: 'Iron', rarity: 'COMMON' },
  { symbol: 'Si', name: 'Silicon', rarity: 'COMMON' },
  { symbol: 'Cu', name: 'Copper', rarity: 'UNCOMMON' },
  { symbol: 'Ti', name: 'Titanium', rarity: 'UNCOMMON' },
  { symbol: 'Li', name: 'Lithium', rarity: 'UNCOMMON' },
  { symbol: 'Au', name: 'Gold', rarity: 'RARE' },
  { symbol: 'Pt', name: 'Platinum', rarity: 'RARE' },
  { symbol: 'Xe', name: 'Xenon', rarity: 'RARE' },
  { symbol: 'U', name: 'Uranium', rarity: 'EXOTIC' },
  { symbol: 'Pu', name: 'Plutonium', rarity: 'SUPERHEAVY' },
];
