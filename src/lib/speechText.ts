import { lookup } from '@/lib/records';
import type { CopilotCard } from './copilotTypes';

/** A rewrite of one written form into the words a voice should say. */
type Rewrite = readonly [pattern: RegExp, replacement: string];

/** Chrome stops a single utterance after about 15 seconds, so no chunk may run much longer. */
const MAX_CHUNK_CHARS = 200;

const SYMBOL_REWRITES: readonly Rewrite[] = [
  [/\*\*/g, ''],
  [/\p{Extended_Pictographic}/gu, ''],
  [/[“”‘]/g, ''],
  [/(\d)\s*–\s*(\d)/g, '$1 to $2'],
  [/\s*→\s*/g, ' to '],
  [/\s*×\s*/g, ' times '],
  [/\s*÷\s*/g, ' divided by '],
  [/\s*[—–·]\s*/g, ', '],
  [/…/g, '.'],
  [/^[ \t]*[•›][ \t]*/gm, ''],
  [/(\d)\s*\/\s*(\d)/g, '$1 of $2'],
];

interface SpokenUnit {
  /** Matches an amount, the abbreviation and an optional `/hr`: `1,000 CR`, `48 CR/hr`. */
  readonly pattern: RegExp;
  readonly singular: string;
  readonly plural: string;
}

function spokenUnit(abbreviation: string, singular: string, plural: string): SpokenUnit {
  return { pattern: new RegExp(`(\\d[\\d,.]*) ?${abbreviation}\\b(/hr)?`, 'g'), singular, plural };
}

/** The units the game writes as capitals after a number. */
const SPOKEN_UNITS: readonly SpokenUnit[] = [
  spokenUnit('CR', 'credit', 'credits'),
  spokenUnit('LY', 'light year', 'light years'),
  spokenUnit('EN', 'energy', 'energy'),
];

function spellUnits(text: string): string {
  return SPOKEN_UNITS.reduce(
    (current, { pattern, singular, plural }) =>
      current.replace(pattern, (_match: string, amount: string, perHour: string | undefined) => {
        const unit = amount === '1' ? singular : plural;
        return `${amount} ${unit}${perHour === undefined ? '' : ' per hour'}`;
      }),
    text
  );
}

const DURATION_UNITS: Readonly<Record<string, string>> = {
  h: 'hour',
  m: 'minute',
  s: 'second',
};

/** `1m 40s` → `1 minute 40 seconds`; a number inside a name such as `Kepler-186s` is left alone. */
function spellDurations(text: string): string {
  return text.replace(
    /(^|[^-\w.])(\d+)([hms])\b/g,
    (_match: string, before: string, amount: string, unit: string) =>
      `${before}${amount} ${lookup(DURATION_UNITS, unit) ?? unit}${amount === '1' ? '' : 's'}`
  );
}

function spellSymbols(text: string): string {
  return SYMBOL_REWRITES.reduce(
    (current, [pattern, replacement]) => current.replace(pattern, replacement),
    text
  );
}

/** A line that ends without punctuation gets a full stop, so the voice pauses between lines. */
function breakLines(text: string): string {
  return text.replace(/([^.!?:;,\s])[ \t]*\n+[ \t]*/g, '$1. ').replace(/\s*\n+\s*/g, ' ');
}

function tidy(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/,(\s*,)+/g, ',')
    .trim();
}

/** The words a voice should say for one StarBot reply: markup, symbols and units spelled out. */
export function speechTextFor(reply: string): string {
  return tidy(breakLines(spellDurations(spellUnits(spellSymbols(reply)))));
}

/** Packs comma-separated clauses into pieces of at most `MAX_CHUNK_CHARS`. */
function packClauses(sentence: string): string[] {
  const clauses = sentence.replace(/([,;:])\s+/g, '$1\n').split('\n');
  return clauses.reduce<string[]>((pieces, clause) => {
    const last = pieces.at(-1);
    if (last !== undefined && last.length + clause.length < MAX_CHUNK_CHARS) {
      return [...pieces.slice(0, -1), `${last} ${clause}`];
    }
    return [...pieces, clause];
  }, []);
}

/** How many rows of a telemetry card are read aloud: the top of it, never the whole table. */
export const SPOKEN_CARD_ROWS = 4;

/** What a voice reads for one StarBot reply: its text, then the top rows of its card. */
export function spokenReplyText(reply: {
  readonly text: string;
  readonly card?: CopilotCard;
}): string {
  const rows = (reply.card?.rows ?? [])
    .slice(0, SPOKEN_CARD_ROWS)
    .map((row) => `${row.label}: ${row.value}`);
  return [reply.text, ...rows].join('\n');
}

/** Sentence-sized pieces, each short enough to finish before a browser cuts it off. */
export function speechChunksFor(reply: string): string[] {
  return speechTextFor(reply)
    .replace(/([.!?]+)\s+/g, '$1\n')
    .split('\n')
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== '')
    .flatMap((sentence) =>
      sentence.length > MAX_CHUNK_CHARS ? packClauses(sentence) : [sentence]
    );
}
