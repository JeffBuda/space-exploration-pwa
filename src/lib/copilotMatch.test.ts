import { describe, it, expect } from 'vitest';
import {
  matchTarget,
  matchesWordsFuzzy,
  normalizeKey,
  typoLimit,
  type MatchCandidate,
} from './copilotMatch';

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

  it('drops a possessive and any apostrophe, so harmless differences match', () => {
    expect(normalizeKey('Earth’s')).toBe('earth');
    expect(normalizeKey("Earth's")).toBe('earth');
    expect(normalizeKey("O'Neill")).toBe('oneill');
  });
});

describe('edit distance budget', () => {
  it('accepts one edit in a four-letter name, and no more', () => {
    const iron: MatchCandidate<string>[] = [{ value: 'Fe', keys: ['Fe', 'iron'] }];
    expect(matchTarget('ircn', iron)).toMatchObject({ status: 'match', value: 'Fe' });
    expect(matchTarget('irc', iron)).toEqual({ status: 'none' });
  });

  it('counts an adjacent swap as one edit, as a mistyped name does', () => {
    const iron: MatchCandidate<string>[] = [{ value: 'Fe', keys: ['Fe', 'iron'] }];
    expect(matchTarget('iorn', iron)).toMatchObject({ status: 'match', value: 'Fe', via: 'typo' });
    const tesla: MatchCandidate<string>[] = [{ value: 'tesla', keys: ['tesla'] }];
    expect(matchTarget('tesal', tesla)).toMatchObject({ status: 'match', value: 'tesla' });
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

  it('asks rather than picks when a two-letter prefix is the only hit', () => {
    expect(matchTarget('ha', SYSTEMS)).toMatchObject({
      status: 'ambiguous',
      values: ['hawking'],
      via: 'prefix',
    });
    expect(matchTarget('haw', SYSTEMS)).toMatchObject({ status: 'match', value: 'hawking' });
  });

  it('matches a transposed name within the typo budget', () => {
    expect(matchTarget('hawikng', SYSTEMS)).toMatchObject({ status: 'match', value: 'hawking' });
  });

  it('keeps ties in candidate order, so the result never depends on hash or sort luck', () => {
    const candidates: MatchCandidate<string>[] = [
      { value: 'second', keys: ['abcdxx'] },
      { value: 'first', keys: ['abcdyy'] },
    ];
    expect(matchTarget('abcdzz', candidates)).toMatchObject({
      status: 'ambiguous',
      values: ['second', 'first'],
    });
  });
});

describe('typo-tolerant phrase matching (US-CP-04)', () => {
  it('budgets typos by typed length: none under 4, one up to 5, two from 6', () => {
    expect(typoLimit(2)).toBe(0);
    expect(typoLimit(3)).toBe(0);
    expect(typoLimit(4)).toBe(1);
    expect(typoLimit(5)).toBe(1);
    expect(typoLimit(6)).toBe(2);
    expect(typoLimit(9)).toBe(2);
  });

  it('matches a transposed word and a doubled letter', () => {
    expect(matchesWordsFuzzy(['status'], ['stauts'])).toBe(true);
    expect(matchesWordsFuzzy(['land'], ['landd'])).toBe(true);
    expect(matchesWordsFuzzy(['cargo'], ['crago'])).toBe(true);
  });

  it('let a short template word be one edit off when three other words anchor it', () => {
    expect(
      matchesWordsFuzzy(
        ['what', 'should', 'i', 'do', 'next'],
        ['what', 'should', 'i', 'di', 'next']
      )
    ).toBe(true);
    expect(matchesWordsFuzzy(['do'], ['di'])).toBe(false);
    expect(matchesWordsFuzzy(['what', 'do', 'next'], ['what', 'di', 'next'])).toBe(false);
  });

  it('never matches a word that merely contains the phrase word, or one with a new first letter', () => {
    expect(matchesWordsFuzzy(['port'], ['export'])).toBe(false);
    expect(matchesWordsFuzzy(['where', 'am', 'i'], ['there', 'am', 'i'])).toBe(false);
  });

  it('can require the phrase to start the utterance', () => {
    const words = ['select', 'what', 'should', 'i', 'di', 'next'];
    expect(matchesWordsFuzzy(['what', 'should', 'i', 'do', 'next'], words)).toBe(true);
    expect(matchesWordsFuzzy(['what', 'should', 'i', 'do', 'next'], words, true)).toBe(false);
  });
});

describe('spoken-number queries (US-CP-01)', () => {
  const BODIES: MatchCandidate<string>[] = [
    { value: 'hawking:p1', keys: ['hawking:p1', 'Hawking c'] },
    { value: 'hawking:p1:m0', keys: ['hawking:p1:m0', 'Hawking c-1'] },
  ];

  it.each(['hawking c one', 'Hawking C – one', 'hawking c-1', 'hawking c 1', 'hawking c first'])(
    'reads "%s" as the moon Hawking c-1',
    (query) => {
      expect(matchTarget(query, BODIES)).toMatchObject({
        status: 'match',
        value: 'hawking:p1:m0',
        via: 'exact',
      });
    }
  );

  it('reads a spoken contract index as its digit', () => {
    const contracts: MatchCandidate<string>[] = [{ value: 'c2', keys: ['contract-2'] }];
    expect(matchTarget('contract two', contracts)).toMatchObject({
      status: 'match',
      value: 'c2',
    });
  });

  it('never guesses when a spoken designator ties between bodies', () => {
    const tied: MatchCandidate<string>[] = [
      { value: 'a', keys: ['Hawking c-1'] },
      { value: 'b', keys: ['Hawking C1'] },
    ];
    expect(matchTarget('hawking c one', tied)).toMatchObject({
      status: 'ambiguous',
      values: ['a', 'b'],
    });
  });
});
