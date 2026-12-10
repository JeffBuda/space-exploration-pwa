/** Password Haxr: crack a six-letter cipher one slot at a time, left to right, before its time to live runs out. */
export const PASSWORD_HAXR = {
  CODE_LENGTH: 6,
  /** The slots are drawn as two groups of this many (3 + 3). */
  GROUP_SIZE: 3,
  ALPHABET: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  TIME_LIMIT_SECONDS: { MIN: 12, MAX: 60, DEFAULT: 40 },
  /** Uncracked slots change their decorative glyph this often: 24 steps at 60 Hz is 2.5 changes a second, under the 3 a second flashing ceiling. */
  SCRAMBLE_INTERVAL_STEPS: 24,
  /** A d100 skip roll at or above this breaches the cipher; below it the terminal locks. */
  D100_SUCCESS_THRESHOLD: 50,
} as const;

export const LETTER_COUNT = PASSWORD_HAXR.ALPHABET.length;
