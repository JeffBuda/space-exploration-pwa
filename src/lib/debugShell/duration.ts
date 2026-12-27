/** Reading a length of time out of words: "90s", "10 minutes", "1h30m", "an hour", "half a day". Pure. */
import { lookup } from '../records';
import { numberAt, type Word } from './tokens';

const SECONDS: Readonly<Record<string, number>> = {
  s: 1,
  sec: 1,
  secs: 1,
  second: 1,
  seconds: 1,
  m: 60,
  min: 60,
  mins: 60,
  minute: 60,
  minutes: 60,
  h: 3600,
  hr: 3600,
  hrs: 3600,
  hour: 3600,
  hours: 3600,
  d: 86400,
  day: 86400,
  days: 86400,
  w: 604800,
  week: 604800,
  weeks: 604800,
};

const GLUED_PAIR = /(\d+(?:\.\d+)?)([a-z]+)/g;
const ARTICLES: ReadonlySet<string> = new Set(['a', 'an']);

/** "1h30m" or "90s": every number in the word carries its own unit. */
function gluedSeconds(low: string): number | null {
  const pairs = [...low.matchAll(GLUED_PAIR)];
  if (pairs.length === 0 || pairs.map(([whole]) => whole).join('') !== low) return null;
  const parts = pairs.map(
    ([, amount, unit]) => Number(amount) * (lookup(SECONDS, unit) ?? Number.NaN)
  );
  return parts.some(Number.isNaN) ? null : parts.reduce((sum, part) => sum + part, 0);
}

function unitAfter(words: readonly Word[], at: number): number | null {
  const unit = words.at(at);
  return unit === undefined ? null : (lookup(SECONDS, unit.low) ?? null);
}

/** One term at `at` and how many words it took: "10 minutes", "an hour", "half a day" or "1h30m". */
function termAt(
  words: readonly Word[],
  at: number
): { readonly seconds: number; readonly length: number } | null {
  const word = words[at];
  const glued = gluedSeconds(word.low);
  if (glued !== null) return { seconds: glued, length: 1 };
  if (word.low === 'half' && ARTICLES.has(words.at(at + 1)?.low ?? '')) {
    const unit = unitAfter(words, at + 2);
    return unit === null ? null : { seconds: unit / 2, length: 3 };
  }
  const amount = ARTICLES.has(word.low) ? { value: 1, length: 1 } : numberAt(words, at);
  const unit = amount === null ? null : unitAfter(words, at + amount.length);
  return amount === null || unit === null
    ? null
    : { seconds: amount.value * unit, length: amount.length + 1 };
}

/** The seconds the words name, or null when any word is not part of a length of time. */
export function parseDuration(words: readonly Word[]): number | null {
  let total = 0;
  let at = 0;
  while (at < words.length) {
    if (words[at].low === 'and' || words[at].low === 'for') {
      at++;
      continue;
    }
    const term = termAt(words, at);
    if (term === null) return null;
    total += term.seconds;
    at += term.length;
  }
  return total > 0 ? Math.round(total) : null;
}
