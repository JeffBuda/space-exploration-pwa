/**
 * How a player says a probe's name: `Magellan-1`, `magellan 1`, `magellan one`, `magellan dash one`,
 * or just `magellan` when only one probe carries that explorer. The words are the fixed explorer
 * list of `probeNames`, so a bare word only counts as a probe when a probe of that name exists.
 * Pure.
 */
import { EXPLORER_NAMES } from '@/engine/probeNames';

const NUMBER_WORDS = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
] as const;

const EXPLORERS = EXPLORER_NAMES.map((name) => name.toLowerCase());
const ROUND = `\\d+|${NUMBER_WORDS.join('|')}`;
const TAIL = `(?:(?:\\s*-\\s*|\\s+)(?:dash\\s+)?(${ROUND}))?`;

/** A probe name inside a larger pattern, with an optional "probe" before it and no capture group. */
export const PROBE_NAME_SOURCE = `(?:probe )?(?:${EXPLORERS.join('|')})(?:(?:\\s*-\\s*|\\s+)(?:dash\\s+)?(?:${ROUND}))?`;

const NAME_PATTERN = new RegExp(`^(?:probe )?(${EXPLORERS.join('|')})${TAIL}$`);

/** An explorer and, when the player gave one, the round number. */
export interface SpokenProbeName {
  readonly explorer: string;
  readonly round: number | null;
}

function roundNumber(word: string): number {
  const spoken = NUMBER_WORDS.findIndex((candidate) => candidate === word);
  return spoken >= 0 ? spoken + 1 : Number(word);
}

/** The explorer and round in `text`, or null when it is not a probe name. */
export function parseSpokenProbeName(text: string): SpokenProbeName | null {
  const match = NAME_PATTERN.exec(text);
  if (!match) return null;
  const explorer = match[1];
  const round = match.at(2);
  return { explorer, round: round === undefined ? null : roundNumber(round) };
}

/** The key a command carries: `magellan-1`, or `magellan` for a bare explorer. */
export function probeNameKey(spoken: SpokenProbeName): string {
  return spoken.round === null ? spoken.explorer : `${spoken.explorer}-${String(spoken.round)}`;
}

const FULL_KEY = /-\d+$/;

/** True when a probe called `name` is what the key names: its full name, or its explorer. */
export function nameMatchesKey(name: string | undefined, key: string): boolean {
  if (name === undefined) return false;
  const lower = name.toLowerCase();
  return FULL_KEY.test(key) ? lower === key : lower.startsWith(`${key}-`);
}

/** `magellan-1` as the player reads it: `Magellan-1`. */
export function displayProbeKey(key: string): string {
  return `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
}
