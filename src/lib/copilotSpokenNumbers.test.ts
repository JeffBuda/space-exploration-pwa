/**
 * Spoken-number folding for dictated StarBot input (US-CP-01): number words
 * become digits inside identifiers, and composed quantities ("two hundred")
 * parse as one value.
 */
import { describe, it, expect } from 'vitest';
import {
  parseSpokenNumber,
  quantityFromTokens,
  spokenDigitKey,
  spokenWordValue,
} from './copilotSpokenNumbers';

describe('spokenWordValue', () => {
  it.each([
    ['zero', 0],
    ['one', 1],
    ['twenty', 20],
    ['first', 1],
    ['second', 2],
    ['third', 3],
  ])('reads "%s" as %i', (word, expected) => {
    expect(spokenWordValue(word)).toBe(expected);
  });

  it('is case-insensitive and returns undefined for other words', () => {
    expect(spokenWordValue('Two')).toBe(2);
    expect(spokenWordValue('iron')).toBeUndefined();
  });
});

describe('parseSpokenNumber', () => {
  it.each([
    { tokens: ['two', 'hundred', 'seconds'], expected: { value: 200, length: 2 } },
    { tokens: ['one', 'hundred', 'twenty', 'five'], expected: { value: 125, length: 4 } },
    { tokens: ['two', 'thousand'], expected: { value: 2000, length: 2 } },
    { tokens: ['three'], expected: { value: 3, length: 1 } },
  ])('parses $tokens', ({ tokens, expected }) => {
    expect(parseSpokenNumber(tokens)).toEqual(expected);
  });

  it('starts at the given index', () => {
    expect(parseSpokenNumber(['wait', 'two', 'minutes'], 1)).toEqual({ value: 2, length: 1 });
  });

  it('returns undefined when no number starts at the index', () => {
    expect(parseSpokenNumber(['iron'])).toBeUndefined();
    expect(parseSpokenNumber(['hundred'])).toBeUndefined();
    expect(parseSpokenNumber([], 0)).toBeUndefined();
  });
});

describe('quantityFromTokens', () => {
  it('takes a digit quantity and the words around it', () => {
    expect(quantityFromTokens(['buy', '5', 'iron'])).toEqual({
      quantity: 5,
      rest: ['buy', 'iron'],
    });
  });

  it('takes a composed spoken quantity', () => {
    expect(quantityFromTokens(['two', 'hundred', 'iron'])).toEqual({
      quantity: 200,
      rest: ['iron'],
    });
  });

  it('defaults to 1 when no quantity is named', () => {
    expect(quantityFromTokens(['iron'])).toEqual({ quantity: 1, rest: ['iron'] });
  });
});

describe('spokenDigitKey', () => {
  it.each([
    ['Hawking C – one', 'hawkingc1'],
    ['hawking c-1', 'hawkingc1'],
    ['contract two', 'contract2'],
    ['Kepler-186', 'kepler186'],
  ])('folds "%s" to "%s"', (query, expected) => {
    expect(spokenDigitKey(query)).toBe(expected);
  });
});
