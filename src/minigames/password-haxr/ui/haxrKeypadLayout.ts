/** One keyboard row. `indent` is 1 when the row starts half a key in, as the QWERTY middle row does. */
export interface KeypadRow {
  readonly indent: 0 | 1;
  readonly keys: readonly string[];
}

/** The keys that are not letters. They are drawn at 1.5 key widths and do nothing in this game. */
export const UTILITY_KEYS = { ENTER: 'Enter', BACKSPACE: 'Backspace' } as const;

export type UtilityKey = keyof typeof UTILITY_KEYS;

const UTILITY_KEY_NAMES: readonly string[] = Object.keys(UTILITY_KEYS);

export function isUtilityKey(key: string): key is UtilityKey {
  return UTILITY_KEY_NAMES.includes(key);
}

export const KEYPAD_ROWS: readonly KeypadRow[] = [
  { indent: 0, keys: ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'] },
  { indent: 1, keys: ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'] },
  { indent: 0, keys: ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACKSPACE'] },
];
