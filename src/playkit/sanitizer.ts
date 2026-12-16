/** Speech-safe text factory: `speak()` is the only `SpokenText` writer (GRD-030). */

import { lookup } from '@/lib/records';
import { SpokenText } from './types';

export const PRONUNCIATION_LEXICON: Readonly<Record<string, string>> = {
  EN: 'energy',
  CR: 'credits',
  LY: 'light-years',
};

/** Spoken form of each symbol a screen reader would spell out or skip. */
export const SYMBOL_WORDS: Readonly<Record<string, string>> = {
  '->': 'to',
  '=>': 'to',
  '≥': 'at least',
  '≤': 'at most',
  '±': 'plus or minus',
  '×': 'times',
  '%': 'percent',
  '+': 'plus',
  '&': 'and',
  '=': 'equals',
  '@': 'at',
  '/': 'per',
};

const ABBREVIATION = new RegExp(
  String.raw`\b(${Object.keys(PRONUNCIATION_LEXICON).join('|')})\b`,
  'g'
);
const SYMBOL = /->|=>|[≥≤±×%+&=@/]/g;
const SYSTEM_ID = /\b[a-z]+-\d{3,}(?:[-:][a-z0-9]+)*\b/gi;
const MARKDOWN = /[{}()[\]*_`#|!>~]+/g;
const SPACES = /\s+/g;
// Applied after SPACES in `sanitize`, so every whitespace run is one space by then.
const SPACE_BEFORE_PUNCTUATION = / ([.,;:?])/g;

class Spoken extends SpokenText {
  constructor(readonly text: string) {
    super();
  }
}

function sanitize(raw: string): string {
  return raw
    .replace(ABBREVIATION, (match) => lookup(PRONUNCIATION_LEXICON, match) ?? match)
    .replace(SYSTEM_ID, ' ')
    .replace(SYMBOL, (match) => ` ${lookup(SYMBOL_WORDS, match) ?? match} `)
    .replace(MARKDOWN, ' ')
    .replace(SPACES, ' ')
    .replace(SPACE_BEFORE_PUNCTUATION, '$1')
    .trim();
}

/** Create a `SpokenText`. The only writer of the brand. */
export function speak(raw: string): SpokenText {
  return new Spoken(sanitize(raw));
}
