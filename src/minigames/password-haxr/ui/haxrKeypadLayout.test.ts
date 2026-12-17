import { describe, expect, it } from 'vitest';
import { PASSWORD_HAXR } from '../constants';
import { KEYPAD_ROWS, isUtilityKey } from './haxrKeypadLayout';

describe('haxrKeypadLayout', () => {
  it('places every letter exactly once, in QWERTY rows of 10, 9 and 7 letters', () => {
    const letters = KEYPAD_ROWS.flatMap((row) => row.keys).filter((key) => !isUtilityKey(key));
    expect([...letters].sort().join('')).toBe(PASSWORD_HAXR.ALPHABET);
    expect(KEYPAD_ROWS.map((row) => row.keys.filter((key) => !isUtilityKey(key)).length)).toEqual([
      10, 9, 7,
    ]);
  });

  it('draws ENTER and BACKSPACE on the bottom row, at either end', () => {
    expect(KEYPAD_ROWS[2]?.keys[0]).toBe('ENTER');
    expect(KEYPAD_ROWS[2]?.keys.at(-1)).toBe('BACKSPACE');
    expect(isUtilityKey('A')).toBe(false);
  });
});
