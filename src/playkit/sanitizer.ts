/** Speech-safe text factory: `speak()` is the only `SpokenText` writer (GRD-030). */

import { spokenTextBrand, type SpokenText } from './types';

export const PRONUNCIATION_LEXICON: Readonly<Record<string, string>> = {
  EN: 'energy',
  CR: 'credits',
  LY: 'light-years',
  HP: 'hit points',
  ENERGY: 'energy',
  CREDITS: 'credits',
};

const SYSTEM_ID = /\b[a-z]+-\d{3,}\b/g;
const MARKDOWN = /[}{)(*_`#|!>~]+/g;
const SPACES = /\s+/g;
const SYMBOLS = /->|=>|=>|≥|≤|±/g;

function sanitize(raw: string): string {
  // Expand abbreviations as whole words first.
  const text = raw
    .replace(/\b(EN|CR|LY|HP)\b/gi, (match) => PRONUNCIATION_LEXICON[match.toUpperCase()] ?? match)
    .replace(SYSTEM_ID, ' ')
    .replace(SYMBOLS, ' ')
    .replace(MARKDOWN, ' ')
    .replace(/\[/g, ' ')
    .replace(/\]/g, ' ')
    .replace(SPACES, ' ')
    .trim();
  return text;
}

/** Create a `SpokenText`. The only writer of the branded type. */
export function speak(raw: string): SpokenText {
  return { [spokenTextBrand]: true, text: sanitize(raw) };
}
