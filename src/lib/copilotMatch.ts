/**
 * Context-scoped fuzzy matching for the Ship Co-Pilot parser.
 *
 * Pure string helpers (no engine, React or DOM). A query is matched against a
 * caller-supplied candidate list in four stages — exact key, unique prefix, then
 * a bounded Levenshtein distance — so a command can only ever resolve to a
 * system, body or element the caller put in scope.
 */

export interface MatchCandidate<T> {
  readonly value: T;
  /** Raw labels the player may type: id, name, symbol, … */
  readonly keys: readonly string[];
}

/** How a query found its target: an exact key, a unique prefix, or a typo-tolerant fuzzy match. */
export type MatchVia = 'exact' | 'prefix' | 'typo';

export type MatchResult<T> =
  | { readonly status: 'match'; readonly value: T; readonly via: MatchVia }
  | { readonly status: 'ambiguous'; readonly values: readonly T[]; readonly via: MatchVia }
  | { readonly status: 'none' };

/** Lower-case and drop everything but letters and digits (`Kepler-186` → `kepler186`). */
export function normalizeKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Classic edit distance between two short strings. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      row.push(Math.min(previous[j] + 1, row[j - 1] + 1, substitution));
    }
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
      distance: Math.min(...candidate.keys.map((key) => levenshtein(query, normalizeKey(key)))),
    }))
    .filter((entry) => entry.distance <= limit);
  const best = Math.min(...scored.map((entry) => entry.distance));
  return scored.filter((entry) => entry.distance === best).map((entry) => entry.value);
}

/**
 * Resolve `query` against `candidates`: exact key → prefix (2+ letters) → fuzzy.
 * The first stage that finds anything decides; several hits are `ambiguous`.
 */
export function matchTarget<T>(
  query: string,
  candidates: readonly MatchCandidate<T>[]
): MatchResult<T> {
  const normalized = normalizeKey(query);
  if (normalized.length === 0) return { status: 'none' };
  const exact = matchingValues(candidates, (key) => key === normalized);
  if (exact.length > 0) return toResult(exact, 'exact');
  if (normalized.length >= 2) {
    const prefix = matchingValues(candidates, (key) => key.startsWith(normalized));
    if (prefix.length > 0) return toResult(prefix, 'prefix');
  }
  return toResult(bestFuzzy(normalized, candidates), 'typo');
}
