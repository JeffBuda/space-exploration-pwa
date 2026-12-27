/** Typo- and prefix-tolerant lookup of a typed word in one of the vocabulary tables. Pure. */
import { matchTarget, type MatchCandidate } from '../copilotMatch';
import { lookup } from '../records';

export interface WordHit<T> {
  readonly value: T;
  /** The canonical word the typed one stood for, or null when it was already exact. */
  readonly meant: string | null;
}

const MIN_FUZZY_LETTERS = 4;
const CANDIDATES = new WeakMap<object, readonly MatchCandidate<string>[]>();

function candidatesOf(table: Readonly<Record<string, unknown>>): readonly MatchCandidate<string>[] {
  const known = CANDIDATES.get(table);
  if (known !== undefined) return known;
  const built = Object.keys(table).map((word) => ({ value: word, keys: [word] }));
  CANDIDATES.set(table, built);
  return built;
}

/** Exact first. A longer word then matches by unique prefix or a small typo, and reports the word it meant. */
export function matchWord<T>(low: string, table: Readonly<Record<string, T>>): WordHit<T> | null {
  const exact = lookup(table, low);
  if (exact !== undefined) return { value: exact, meant: null };
  if (low.length < MIN_FUZZY_LETTERS) return null;
  const found = matchTarget(low, candidatesOf(table));
  if (found.status !== 'match') return null;
  const value = lookup(table, found.value);
  return value === undefined ? null : { value, meant: found.value };
}

/** True when the table holds `low` exactly: no correction, no guessing. */
export function hasWord(low: string, table: Readonly<Record<string, unknown>>): boolean {
  return lookup(table, low) !== undefined;
}
