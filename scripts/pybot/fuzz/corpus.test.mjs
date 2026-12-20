import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { caseNameFor, sampleCaseName, writeCorpusCase } from './corpus.mjs';

const NAME_PATTERN = /^[a-z][a-z0-9_]*$/;
const SOURCE = 'def main():\n    return 1 // 0\n';

describe('case names for the corpus (S2-7, PB-148)', () => {
  it('names a minimised case fuzz_ and a content hash, in the corpus name format', () => {
    const name = caseNameFor(SOURCE);
    expect(name).toMatch(/^fuzz_[0-9a-f]{12}$/);
    expect(NAME_PATTERN.test(name)).toBe(true);
  });

  it('gives the same name to the same source, and different names to different sources', () => {
    expect(caseNameFor(SOURCE)).toBe(caseNameFor(SOURCE));
    expect(caseNameFor(SOURCE)).not.toBe(caseNameFor(`${SOURCE}\n`));
  });

  it('names a sample program by its seed and index, so a re-run gives the same names', () => {
    expect(sampleCaseName(7, 3)).toBe('fuzz_s7_003');
    expect(NAME_PATTERN.test(sampleCaseName(12, 140))).toBe(true);
  });
});

describe('writeCorpusCase: append-only, idempotent, LF text (S2-7, TESTING rule 5)', () => {
  let dir;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'pybot-corpus-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('writes the source as an LF .py file in the corpus directory', () => {
    const result = writeCorpusCase({ corpusDir: dir, name: 'fuzz_case', source: SOURCE });
    expect(result.written).toBe(true);
    expect(readFileSync(join(dir, 'fuzz_case.py'), 'utf8')).toBe(SOURCE);
  });

  it('writes nothing when the same case is already there with the same text', () => {
    writeCorpusCase({ corpusDir: dir, name: 'fuzz_case', source: SOURCE });
    expect(writeCorpusCase({ corpusDir: dir, name: 'fuzz_case', source: SOURCE }).written).toBe(
      false
    );
  });

  it('refuses to change a case that is already committed (append-only)', () => {
    writeCorpusCase({ corpusDir: dir, name: 'fuzz_case', source: SOURCE });
    expect(() =>
      writeCorpusCase({ corpusDir: dir, name: 'fuzz_case', source: 'def main():\n    return 2\n' })
    ).toThrow(/changed after it was committed/);
  });

  it('does not overwrite an unrelated file that happens to share the name', () => {
    writeFileSync(join(dir, 'fuzz_other.py'), 'def main():\n    return 9\n');
    expect(() => writeCorpusCase({ corpusDir: dir, name: 'fuzz_other', source: SOURCE })).toThrow();
  });
});
