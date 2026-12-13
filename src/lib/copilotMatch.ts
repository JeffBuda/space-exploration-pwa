/**
 * Context-scoped fuzzy matching for the Ship Co-Pilot parser and entity extractor.
 *
 * Pure string helpers (no engine, React or DOM). A query is matched against a
 * caller-supplied candidate list in four stages — exact key, unique prefix, then
 * a bounded edit distance — so a command can only ever resolve to a system, body
 * or element the caller put in scope. Every entity type goes through this one scorer.
 *
 * A dictated query also gets one retry with its number words folded to digits
 * ("hawking c one" → "hawkingc1") at the exact and prefix stages only, so a
 * spoken identifier reads as the name typed, never as a typo of something else.
 */
import { spokenDigitKey } from './copilotSpokenNumbers';

export interface MatchCandidate<T> {
  readonly value: T;
  /** Raw labels the player may type: id, name, symbol, … */
  readonly keys: readonly string[];
}

/** How a query found its target: an exact key, a unique prefix, or a typo-tolerant fuzzy match. */
export type MatchVia = 'exact' | 'prefix' | 'typo';

/**
 * `ambiguous` covers two cases: several targets fit, or one target fits only as a prefix
 * too short to trust. The caller must ask the player to confirm both.
 */
export type MatchResult<T> =
  | { readonly status: 'match'; readonly value: T; readonly via: MatchVia }
  | { readonly status: 'ambiguous'; readonly values: readonly T[]; readonly via: MatchVia }
  | { readonly status: 'none' };

/** A prefix names a target on its own only from this many letters ("Te" is not enough). */
const MIN_PREFIX_LETTERS = 3;

/** Lower-case, drop a possessive "'s", then keep only letters and digits (`Kepler-186` → `kepler186`, `Earth’s` → `earth`). */
export function normalizeKey(text: string): string {
  const cached = KEY_CACHE.get(text);
  if (cached !== undefined) return cached;
  const key = text
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (KEY_CACHE.size >= KEY_CACHE_LIMIT) KEY_CACHE.clear();
  KEY_CACHE.set(text, key);
  return key;
}

/** Candidate names repeat on every chat turn, so their normalized keys are kept; the cap bounds typed text. */
const KEY_CACHE = new Map<string, string>();
const KEY_CACHE_LIMIT = 5000;

/**
 * Edit distance between two short strings. An adjacent swap costs one edit, so "iorn" is one
 * edit from "iron" and "tesal" one from "tesla", as a mistyped or mis-heard name would be.
 */
function editDistance(a: string, b: string): number {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      const best = Math.min(previous[j] + 1, row[j - 1] + 1, substitution);
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      row.push(swapped ? Math.min(best, beforePrevious[j - 2] + 1) : best);
    }
    beforePrevious = previous;
    previous = row;
  }
  return previous[b.length];
}

/** Typos tolerated for a query of this length: none below 4 letters, 1 up to 5, else 2. */
function maxTypos(queryLength: number): number {
  if (queryLength < 4) return -1;
  return queryLength < 6 ? 1 : 2;
}

function toResult<T>(values: readonly T[], via: MatchVia): MatchResult<T> {
  if (values.length === 0) return { status: 'none' };
  if (values.length === 1) return { status: 'match', value: values[0], via };
  return { status: 'ambiguous', values, via };
}

function prefixResult<T>(values: readonly T[], query: string): MatchResult<T> {
  if (query.length < MIN_PREFIX_LETTERS) return { status: 'ambiguous', values, via: 'prefix' };
  return toResult(values, 'prefix');
}

function matchingValues<T>(
  candidates: readonly MatchCandidate<T>[],
  test: (key: string) => boolean
): T[] {
  return candidates
    .filter((candidate) => candidate.keys.some((key) => test(normalizeKey(key))))
    .map((candidate) => candidate.value);
}

function bestFuzzy<T>(query: string, candidates: readonly MatchCandidate<T>[]): T[] {
  const limit = maxTypos(query.length);
  if (limit < 0) return [];
  const scored = candidates
    .map((candidate) => ({
      value: candidate.value,
      distance: Math.min(
        ...candidate.keys.map((key) => {
          const target = normalizeKey(key);
          return Math.abs(target.length - query.length) > limit
            ? Infinity
            : editDistance(query, target);
        })
      ),
    }))
    .filter((entry) => entry.distance <= limit);
  const best = Math.min(...scored.map((entry) => entry.distance));
  return scored.filter((entry) => entry.distance === best).map((entry) => entry.value);
}

/**
 * Resolve `query` against `candidates`: exact key → prefix → fuzzy. The first stage that
 * finds anything decides. Ties keep the candidates' own order, so the result is deterministic.
 */
export function matchTarget<T>(
  query: string,
  candidates: readonly MatchCandidate<T>[]
): MatchResult<T> {
  const normalized = normalizeKey(query);
  if (normalized.length === 0) return { status: 'none' };
  const exact = matchingValues(candidates, (key) => key === normalized);
  if (exact.length > 0) return toResult(exact, 'exact');
  const spoken = spokenDigitKey(query);
  const spokenRetry = spoken !== normalized && spoken.length > 0;
  if (spokenRetry) {
    const spokenExact = matchingValues(candidates, (key) => key === spoken);
    if (spokenExact.length > 0) return toResult(spokenExact, 'exact');
  }
  if (normalized.length >= 2) {
    const prefix = matchingValues(candidates, (key) => key.startsWith(normalized));
    if (prefix.length > 0) return prefixResult(prefix, normalized);
  }
  if (spokenRetry && spoken.length >= 2) {
    const prefix = matchingValues(candidates, (key) => key.startsWith(spoken));
    if (prefix.length > 0) return prefixResult(prefix, spoken);
  }
  return toResult(bestFuzzy(normalized, candidates), 'typo');
}
