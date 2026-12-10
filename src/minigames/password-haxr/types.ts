/** Leaf types for Password Haxr. A letter is its index in the alphabet, 0 for A to 25 for Z, so the sim is all integers. */

export interface HaxrConfig {
  /** The secret: one letter index per slot. */
  readonly code: readonly number[];
  readonly timeLimitSeconds: number;
}

export type HaxrMode = 'BREACHING' | 'BREACHED' | 'EXPIRED';

export type HaxrGuessResult = 'NONE' | 'HIT' | 'MISS';

export interface HaxrSimState {
  readonly mode: HaxrMode;
  /** Fixed steps run so far. */
  readonly step: number;
  /** Slots cracked so far, which is also the index of the active slot. */
  readonly cursor: number;
  /** Bit `n` is set when letter `n` was tried in the active slot and ruled out. */
  readonly tried: number;
  readonly misses: number;
  /** The latest guess as a letter index; -1 before the first guess. */
  readonly lastLetter: number;
  readonly lastResult: HaxrGuessResult;
}

/** One guess for the active slot. */
export interface HaxrInput {
  readonly letter: number;
}
