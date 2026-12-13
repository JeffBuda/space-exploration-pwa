/** Leaf types for Cargo Snag. */

export type CargoSnagRarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'EXOTIC' | 'SUPERHEAVY';

export interface CargoSnagElement {
  readonly symbol: string;
  readonly name: string;
  readonly rarity: CargoSnagRarity;
}

/** A bay holds one of the layout's elements, or the Scanner Surge that extends the window. */
export type CargoSnagTile =
  { readonly kind: 'ELEMENT'; readonly elementIndex: number } | { readonly kind: 'SURGE' };

export interface CargoSnagConfig {
  /** The scan window in fixed steps, before any Scanner Surge. */
  readonly windowSteps: number;
  /** Fixed steps a Scanner Surge adds to the window. */
  readonly surgeBonusSteps: number;
  /** Fixed steps a wrong pick stays lit. */
  readonly mismatchHighlightSteps: number;
  readonly targetTriplets: number;
  /** The elements this layout hides, three bays each. */
  readonly elements: readonly CargoSnagElement[];
  /** The bays, row by row. */
  readonly tiles: readonly CargoSnagTile[];
}

export type CargoSnagMode = 'PLAYING' | 'WON' | 'TIMED_OUT';

export interface CargoSnagSimState {
  readonly mode: CargoSnagMode;
  /** Fixed steps run so far. */
  readonly step: number;
  /** The step at which the window closes; each Scanner Surge moves it later. */
  readonly closesAtStep: number;
  /** Bays open in the chain the player is building; all hold one element. */
  readonly chain: readonly number[];
  /** Bays cleared for good: a locked triplet or a Scanner Surge. */
  readonly cleared: readonly number[];
  /** Bays showing a wrong pick until `mismatchUntilStep`. */
  readonly mismatch: readonly number[];
  readonly mismatchUntilStep: number;
  readonly triplets: number;
  /** Element indices of the triplets locked so far, in lock order; a win grants these. */
  readonly locked: readonly number[];
}

export type CargoSnagInput =
  { readonly kind: 'FLIP'; readonly bay: number } | { readonly kind: 'RESET_CHAIN' };
