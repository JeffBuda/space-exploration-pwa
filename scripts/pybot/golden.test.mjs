import { describe, expect, it } from 'vitest';
import { readCorpus, readJson, GOLDEN_PATH, MANIFEST_PATH } from './goldenFiles.mjs';
import {
  corpusDigest,
  goldenProblems,
  manifestProblems,
  outcomeProblems,
  sourceDigest,
} from './goldenRules.mjs';

const cases = [
  { name: 'add', source: 'def main():\n    return 1 + 2\n' },
  { name: 'sub', source: 'def main():\n    return 2 - 1\n' },
].map((row) => ({ ...row, sha256: sourceDigest(row.source) }));

const manifestFor = (list) => ({
  cases: list.map(({ name, sha256 }) => ({ name, sha256 })),
  removed: [],
});

const returned = (value) => ({ status: 'returned', value, printed: '', error: null });
const intValue = (text) => ({ type: 'int', value: text });

function goldenFor(list, outcome = returned(intValue('3'))) {
  return {
    python: '3.12.3',
    corpusSha256: corpusDigest(list),
    cases: list.map(({ name, sha256 }) => ({ name, sha256, outcome })),
  };
}

describe('pybot:golden: the committed corpus and golden (S1-4, PB-148)', () => {
  it('lists every corpus program in the append-only manifest', () => {
    expect(manifestProblems(readCorpus(), readJson(MANIFEST_PATH))).toEqual([]);
  });

  it('matches the committed CPython 3.12 golden, digest for digest', () => {
    expect(goldenProblems(readJson(GOLDEN_PATH), readCorpus())).toEqual([]);
  });
});

describe('pybot:golden: the manifest is append-only', () => {
  it('accepts a corpus that equals its manifest', () => {
    expect(manifestProblems(cases, manifestFor(cases))).toEqual([]);
  });

  it('refuses a program whose source changed after it was committed', () => {
    const edited = [{ ...cases[0], source: 'def main():\n    return 9\n' }, cases[1]];
    edited[0].sha256 = sourceDigest(edited[0].source);
    expect(manifestProblems(edited, manifestFor(cases))).toEqual([
      'add: changed after it was committed; add a new case instead',
    ]);
  });

  it('refuses a program that is in the corpus but not yet in the manifest', () => {
    expect(manifestProblems(cases, manifestFor([cases[0]]))).toEqual(['sub: not in the manifest']);
  });

  it('refuses a removed program when the manifest gives no reason', () => {
    expect(manifestProblems([cases[0]], manifestFor(cases))).toEqual([
      'sub: missing from the corpus, with no reason in "removed"',
    ]);
  });

  it('accepts a removed program that has a reason', () => {
    const manifest = {
      cases: manifestFor(cases).cases,
      removed: [{ name: 'sub', reason: 'duplicated the add case' }],
    };
    expect(manifestProblems([cases[0]], manifest)).toEqual([]);
  });

  it('refuses a removal reason that is blank', () => {
    const manifest = {
      cases: manifestFor(cases).cases,
      removed: [{ name: 'sub', reason: '   ' }],
    };
    expect(manifestProblems([cases[0]], manifest)).toEqual([
      'sub: missing from the corpus, with no reason in "removed"',
    ]);
  });

  it('refuses a name that is listed as removed while still in the corpus', () => {
    const manifest = {
      cases: manifestFor(cases).cases,
      removed: [{ name: 'add', reason: 'mistaken' }],
    };
    expect(manifestProblems(cases, manifest)).toEqual([
      'add: listed as removed but still in the corpus',
    ]);
  });

  it('refuses a program name that is not lowercase snake case', () => {
    const odd = [{ name: 'Bad-Name', source: '', sha256: sourceDigest('') }];
    expect(manifestProblems(odd, manifestFor(odd))).toEqual([
      'Bad-Name: the name must match [a-z][a-z0-9_]*',
    ]);
  });
});

describe('pybot:golden: the golden records CPython outcomes', () => {
  it('accepts a golden built from the corpus', () => {
    expect(goldenProblems(goldenFor(cases), cases)).toEqual([]);
  });

  it('names a golden that is not CPython 3.12', () => {
    const golden = { ...goldenFor(cases), python: '3.11.9' };
    expect(goldenProblems(golden, cases)).toEqual(['python 3.11.9 is not CPython 3.12']);
  });

  it('names a golden whose corpus digest is stale', () => {
    const golden = { ...goldenFor(cases), corpusSha256: 'stale' };
    expect(goldenProblems(golden, cases)).toEqual([
      'corpusSha256 does not match the corpus: regenerate with npm run pybot:golden',
    ]);
  });

  it('names a golden that is missing a case', () => {
    const golden = goldenFor(cases.slice(0, 1));
    expect(goldenProblems(golden, cases)).toEqual([
      'corpusSha256 does not match the corpus: regenerate with npm run pybot:golden',
      'the golden has 1 cases, the corpus has 2',
    ]);
  });

  it('names a golden case that does not match its corpus position', () => {
    const golden = goldenFor([cases[1], cases[0]]);
    const problems = goldenProblems(golden, cases);
    expect(problems).toContain('cases[0]: sub does not match the corpus entry at this position');
  });

  it('digests the corpus in order, so a reordered corpus is stale', () => {
    expect(corpusDigest([cases[1], cases[0]])).not.toBe(corpusDigest(cases));
  });

  it('digests a CRLF checkout of a program the same as its committed LF text', () => {
    expect(sourceDigest(cases[0].source.replace(/\n/g, '\r\n'))).toBe(cases[0].sha256);
  });

  it('digests a one-character source change differently', () => {
    expect(sourceDigest(`${cases[0].source} `)).not.toBe(cases[0].sha256);
  });

  it('accepts a raised outcome with a line and an error type', () => {
    const raised = {
      status: 'raised',
      value: null,
      printed: 'before\n',
      error: { type: 'IndexError', line: 3 },
    };
    expect(outcomeProblems(raised, 'x')).toEqual([]);
  });

  it('refuses a returned outcome that also carries an error', () => {
    expect(
      outcomeProblems({ ...returned(intValue('1')), error: { type: 'X', line: 1 } }, 'x')
    ).toEqual(['x: a returned run has no error']);
  });

  it('refuses a raised outcome that also carries a value', () => {
    const raised = {
      status: 'raised',
      value: intValue('1'),
      printed: '',
      error: { type: 'X', line: 1 },
    };
    expect(outcomeProblems(raised, 'x')).toEqual(['x: a raised run has no value']);
  });

  it('refuses an unknown status', () => {
    expect(
      outcomeProblems({ status: 'maybe', value: null, printed: '', error: null }, 'x')
    ).toEqual(['x: unknown status "maybe"']);
  });

  it('refuses an int stored as a number instead of text, so precision cannot be lost', () => {
    expect(outcomeProblems(returned({ type: 'int', value: 3 }), 'x')).toEqual([
      'x.value: int value is malformed',
    ]);
  });

  it('refuses a float that is not a Python repr', () => {
    expect(outcomeProblems(returned({ type: 'float', value: 'one' }), 'x')).toEqual([
      'x.value: float value is malformed',
    ]);
  });

  it('accepts the float reprs CPython prints, including exponents and specials', () => {
    for (const text of ['0.30000000000000004', '1e+16', '1.5e-07', '-0.0', 'inf', '-inf', 'nan']) {
      expect(outcomeProblems(returned({ type: 'float', value: text }), 'x')).toEqual([]);
    }
  });

  it('checks values inside lists, tuples and dicts', () => {
    const nested = {
      type: 'dict',
      items: [
        [
          { type: 'str', value: 'k' },
          { type: 'list', items: [intValue('1'), { type: 'nope' }] },
        ],
      ],
    };
    expect(outcomeProblems(returned(nested), 'x')).toEqual([
      'x.value.items[0].value[1]: unknown type "nope"',
    ]);
  });

  it('refuses a dict entry that is not a key-value pair', () => {
    expect(outcomeProblems(returned({ type: 'dict', items: [[intValue('1')]] }), 'x')).toEqual([
      'x.value.items[0]: not a key-value pair',
    ]);
  });

  it('refuses a printed field that is not text', () => {
    expect(
      outcomeProblems(
        { status: 'returned', value: { type: 'None' }, printed: null, error: null },
        'x'
      )
    ).toEqual(['x: printed must be text']);
  });
});
