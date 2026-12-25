/**
 * The typo stage of `matchTarget` was made faster without changing what it answers. These tests keep the
 * old, slower way of working it out as the oracle and compare it with the current code.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '@/lib/elements';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import {
  boundedEditDistance,
  editDistance,
  matchTarget,
  normalizeKey,
  typoLimit,
  type MatchCandidate,
  type MatchResult,
} from './copilotMatch';
import { spokenDigitKey } from './copilotSpokenNumbers';

const NAMES = ELEMENTS.map((element) => element.name);

function allStrings(alphabet: string, maxLength: number): string[] {
  const byLength = Array.from({ length: maxLength }).reduce<string[][]>(
    (levels) => [
      ...levels,
      (levels.at(-1) ?? []).flatMap((text) => Array.from(alphabet, (char) => text + char)),
    ],
    [['']]
  );
  return byLength.flat();
}

describe('boundedEditDistance', () => {
  it('is the exact distance up to the limit and limit + 1 beyond it, for every short string', () => {
    const strings = allStrings('abc', 5);
    strings.forEach((a) => {
      strings.forEach((b) => {
        [0, 1, 2, 3].forEach((limit) => {
          expect(boundedEditDistance(a, b, limit)).toBe(Math.min(editDistance(a, b), limit + 1));
        });
      });
    });
  });

  const edit = fc.constantFrom('insert', 'delete', 'substitute', 'swap');
  const word = fc.stringMatching(/^[a-z0-9]{0,14}$/);

  function mutated(base: string, kinds: readonly string[], picks: readonly number[]): string {
    return kinds.reduce((text, kind, index) => {
      const at = text.length === 0 ? 0 : (picks[index] ?? 0) % text.length;
      if (kind === 'insert') return `${text.slice(0, at)}x${text.slice(at)}`;
      if (kind === 'delete') return `${text.slice(0, at)}${text.slice(at + 1)}`;
      if (kind === 'substitute') return `${text.slice(0, at)}q${text.slice(at + 1)}`;
      return `${text.slice(0, at)}${text.charAt(at + 1)}${text.charAt(at)}${text.slice(at + 2)}`;
    }, base);
  }

  it('agrees with the exact distance on near and far pairs of realistic words', () => {
    fc.assert(
      fc.property(
        word,
        fc.array(edit, { maxLength: 4 }),
        fc.array(fc.nat(), { minLength: 4, maxLength: 4 }),
        fc.integer({ min: 0, max: 3 }),
        (base, kinds, picks, limit) => {
          const other = mutated(base, kinds, picks);
          expect(boundedEditDistance(base, other, limit)).toBe(
            Math.min(editDistance(base, other), limit + 1)
          );
        }
      ),
      { numRuns: PROPERTY_RUNS * 8 }
    );
  });
});

/** The typo stage as it was: every candidate measured in full, the smallest distance within the limit wins. */
function legacyFuzzy<T>(query: string, candidates: readonly MatchCandidate<T>[]): T[] {
  const limit = typoLimit(query.length);
  if (limit === 0) return [];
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

function legacyResult<T>(values: readonly T[]): MatchResult<T> {
  if (values.length === 0) return { status: 'none' };
  const [only] = values;
  return values.length === 1 && only !== undefined
    ? { status: 'match', value: only, via: 'typo' }
    : { status: 'ambiguous', values, via: 'typo' };
}

function candidatesFrom(names: readonly string[]): MatchCandidate<string>[] {
  return names.map((name) => ({ value: name, keys: [name, name.slice(0, 2)] }));
}

describe('matchTarget typo stage', () => {
  const typed = fc.oneof(
    fc
      .constantFrom(...NAMES)
      .chain((name) =>
        fc
          .tuple(fc.nat({ max: Math.max(0, name.length - 1) }), fc.constantFrom('', 'x', 'q', '1'))
          .map(([at, junk]) => `${name.slice(0, at)}${junk}${name.slice(at + 1)}`)
      ),
    fc.stringMatching(/^[a-z]{2,10}$/)
  );

  it('answers exactly what the full measurement answered, for typed words near and far from names', () => {
    fc.assert(
      fc.property(
        typed,
        fc.uniqueArray(fc.constantFrom(...NAMES), { minLength: 1, maxLength: 40 }),
        (query, names) => {
          const candidates = candidatesFrom(names);
          const normalized = normalizeKey(query);
          const resolvable =
            normalized.length < 2 ||
            spokenDigitKey(query) !== normalized ||
            candidates.some((candidate) =>
              candidate.keys.some((key) => normalizeKey(key).startsWith(normalized))
            );
          fc.pre(!resolvable);
          expect(matchTarget(query, candidates)).toEqual(
            legacyResult(legacyFuzzy(normalized, candidates))
          );
        }
      ),
      { numRuns: PROPERTY_RUNS * 8 }
    );
  });

  it('still finds a mistyped element among all 118', () => {
    const all = candidatesFrom(NAMES);
    expect(matchTarget('irno', all)).toMatchObject({ status: 'match', value: 'Iron', via: 'typo' });
    expect(matchTarget('platinun', all)).toMatchObject({ value: 'Platinum', via: 'typo' });
  });
});

describe('normalizeKey cache', () => {
  it('keeps normalizing correctly after the cache is full', () => {
    Array.from({ length: 5200 }, (_, index) => `Filler ${String(index)}`).forEach((text) => {
      expect(normalizeKey(text)).toBe(`filler${String(index(text))}`);
    });
    expect(normalizeKey('Kepler-186')).toBe('kepler186');
  });
});

function index(text: string): number {
  return Number(text.slice('Filler '.length));
}
