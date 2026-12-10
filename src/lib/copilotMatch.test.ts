import { describe, it, expect } from 'vitest';
import { levenshtein, matchTarget, normalizeKey, type MatchCandidate } from './copilotMatch';

const SYSTEMS: MatchCandidate<string>[] = [
  { value: 'sol', keys: ['sol', 'Sol'] },
  { value: 'kepler-186', keys: ['kepler-186', 'Kepler-186'] },
  { value: 'kepler-452', keys: ['kepler-452', 'Kepler-452'] },
  { value: 'hawking', keys: ['hawking', 'Hawking'] },
];

describe('normalizeKey', () => {
  it('keeps only lower-case letters and digits', () => {
    expect(normalizeKey('Kepler-186 b')).toBe('kepler186b');
    expect(normalizeKey('  ')).toBe('');
  });
});

describe('levenshtein', () => {
  it('counts single-character edits', () => {
    expect(levenshtein('kepler', 'kepler')).toBe(0);
    expect(levenshtein('kepler', 'keplr')).toBe(1);
    expect(levenshtein('hawking', 'hawkins')).toBe(1);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('flaw', 'lawn')).toBe(2);
  });
});

describe('matchTarget', () => {
  it('prefers an exact key', () => {
    expect(matchTarget('SOL', SYSTEMS)).toMatchObject({ status: 'match', value: 'sol' });
    expect(matchTarget('kepler 186', SYSTEMS)).toMatchObject({
      status: 'match',
      value: 'kepler-186',
    });
  });

  it('falls back to a unique prefix, and reports shared prefixes as ambiguous', () => {
    expect(matchTarget('haw', SYSTEMS)).toMatchObject({ status: 'match', value: 'hawking' });
    expect(matchTarget('kepler', SYSTEMS)).toMatchObject({
      status: 'ambiguous',
      values: ['kepler-186', 'kepler-452'],
      via: 'prefix',
    });
  });

  it('tolerates a typo only for long enough queries', () => {
    expect(matchTarget('hawkng', SYSTEMS)).toMatchObject({ status: 'match', value: 'hawking' });
    expect(matchTarget('hawkxng', SYSTEMS)).toMatchObject({ status: 'match', value: 'hawking' });
    expect(matchTarget('sul', SYSTEMS)).toEqual({ status: 'none' });
    expect(matchTarget('hawkxxx', SYSTEMS)).toEqual({ status: 'none' });
  });

  it('picks the closest of several fuzzy hits, and reports a tie as ambiguous', () => {
    const candidates: MatchCandidate<string>[] = [
      { value: 'abcdef', keys: ['abcdef'] },
      { value: 'abcdxx', keys: ['abcdxx'] },
    ];
    expect(matchTarget('abcdeg', candidates)).toMatchObject({ status: 'match', value: 'abcdef' });
    expect(matchTarget('abcdex', candidates)).toMatchObject({
      status: 'ambiguous',
      values: ['abcdef', 'abcdxx'],
      via: 'typo',
    });
  });

  it('finds nothing for an empty or unrelated query', () => {
    expect(matchTarget('', SYSTEMS)).toEqual({ status: 'none' });
    expect(matchTarget('---', SYSTEMS)).toEqual({ status: 'none' });
    expect(matchTarget('zzzzzz', SYSTEMS)).toEqual({ status: 'none' });
  });

  it('does not treat a single letter as a prefix', () => {
    expect(matchTarget('k', SYSTEMS)).toEqual({ status: 'none' });
  });
});
