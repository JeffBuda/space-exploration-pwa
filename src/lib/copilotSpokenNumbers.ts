/**
 * Spoken-number words for the Ship Co-Pilot: iOS dictation turns "c-1" into
 * "c one" and "contract 2" into "contract two", so target matching folds a
 * number word back to its digit when a word sits inside an identifier.
 *
 * This module only converts words to values; it never decides whether a
 * number is a quantity or part of a name. Callers keep that choice (the entity
 * extractor's quantity window, the trade/wait parsers). Pure.
 */
import { lookup } from '@/lib/records';
import { NUMBER_WORDS } from './copilotVocabulary';

/** Ordinal number words usable inside a spoken identifier ("hawking c first" → c-1). */
export const ORDINAL_NUMBER_WORDS: Readonly<Record<string, number>> = {
  first: 1,
  second: 2,
  third: 3,
};

/** Scale words that multiply the number built so far ("two hundred" → 200). */
const SCALE_WORDS: Readonly<Record<string, number>> = {
  hundred: 100,
  thousand: 1000,
};

/** Longest spoken number read as one value ("one hundred twenty five"). */
const MAX_SPOKEN_TOKENS = 5;

/** The value of one spoken number word, cardinal or ordinal, or undefined. */
export function spokenWordValue(word: string): number | undefined {
  const lower = word.toLowerCase();
  return lookup(NUMBER_WORDS, lower) ?? lookup(ORDINAL_NUMBER_WORDS, lower);
}

/**
 * Parse a spoken number starting at `start` ("two hundred seconds" → 200 over
 * two tokens). The first token must be a number word; scale words then fold
 * into the running value ("one hundred twenty five" → 125). Pure.
 */
export function parseSpokenNumber(
  tokens: readonly string[],
  start = 0
): { readonly value: number; readonly length: number } | undefined {
  if (start >= tokens.length) return undefined;
  const first = tokens[start];
  if (spokenWordValue(first) === undefined) return undefined;
  let total = 0;
  let current = 0;
  let length = 0;
  for (let i = start; i < tokens.length && length < MAX_SPOKEN_TOKENS; i++) {
    const word = tokens[i].toLowerCase();
    const scale = lookup(SCALE_WORDS, word);
    const value = spokenWordValue(word);
    if (scale !== undefined) {
      current = (current === 0 ? 1 : current) * scale;
      if (scale === 1000) {
        total += current;
        current = 0;
      }
    } else if (value !== undefined) {
      current += value;
    } else {
      break;
    }
    length += 1;
  }
  return { value: total + current, length };
}

/**
 * The first quantity in a token list — a digit token, or a spoken number
 * ("buy one iron", "wait two hundred seconds") — plus the tokens around it.
 * Defaults to 1 when the list names no quantity. Pure.
 */
export function quantityFromTokens(tokens: readonly string[]): {
  readonly quantity: number;
  readonly rest: readonly string[];
} {
  for (let i = 0; i < tokens.length; i++) {
    if (/^\d+$/.test(tokens[i])) {
      return {
        quantity: Number.parseInt(tokens[i], 10),
        rest: [...tokens.slice(0, i), ...tokens.slice(i + 1)],
      };
    }
    const spoken = parseSpokenNumber(tokens, i);
    if (spoken !== undefined) {
      return {
        quantity: spoken.value,
        rest: [...tokens.slice(0, i), ...tokens.slice(i + spoken.length)],
      };
    }
  }
  return { quantity: 1, rest: tokens };
}

/**
 * The digit-folded key of a query: number-word tokens become digits and every
 * other character is dropped, so "Hawking C – one", "hawking c-1" and
 * "hawking c 1" share the key "hawkingc1". Mirrors `normalizeKey` for text
 * that contains no number words. Pure.
 */
export function spokenDigitKey(query: string): string {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token !== '')
    .map((token) => spokenWordValue(token)?.toString() ?? token)
    .join('');
}
