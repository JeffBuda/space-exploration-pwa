/**
 * Clause tokenizing for the Ship Co-Pilot parser. Pure: lower-cases a clause, removes
 * filler phrases, greetings and articles, and keeps hyphens inside identifiers.
 */
import { normalizeUnicodeDashes, stripPossessives } from './copilotNormalization';
import { FILLER_PHRASES, NOISE_TOKENS } from './copilotVocabulary';

function stripPhrases(text: string): string {
  return FILLER_PHRASES.reduce(
    (current, phrase) => current.split(` ${phrase} `).join(' '),
    ` ${text} `
  );
}

/** Lower-case word tokens with filler, greetings and articles removed (hyphens are kept). */
export function tokenize(clause: string): string[] {
  const text = stripPossessives(normalizeUnicodeDashes(clause).toLowerCase()).replace(
    /[“”"'`,:()]/g,
    ' '
  );
  return stripPhrases(text)
    .split(/\s+/)
    .filter((token) => token.length > 0 && token !== '-' && !NOISE_TOKENS.has(token));
}
