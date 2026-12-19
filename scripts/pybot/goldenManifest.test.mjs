import { describe, expect, it } from 'vitest';
import {
  appendGeneration,
  currentRecord,
  digestOf,
  INPUT_FILES,
  normalizedHash,
  readGenerations,
  staleReasons,
  sha256,
} from './goldenManifest.mjs';

const INPUT_A = { 'scripts/pybot/a.py': 'aaaa' };

describe('pybot:golden: the digest changes when a golden input changes (PB-148)', () => {
  it('is the same for the same inputs and different when one byte of an input changes', () => {
    expect(digestOf(INPUT_A)).toBe(digestOf({ 'scripts/pybot/a.py': 'aaaa' }));
    expect(digestOf(INPUT_A)).not.toBe(digestOf({ 'scripts/pybot/a.py': 'aaab' }));
  });

  it('is the same for CRLF and LF text, so a Windows checkout matches the repository', () => {
    expect(normalizedHash(Buffer.from('a\r\nb\r\n'))).toBe(normalizedHash(Buffer.from('a\nb\n')));
    expect(normalizedHash(Buffer.from('a\nb\n'))).toBe(sha256('a\nb\n'));
  });

  it('hashes every input the generator reads, including the corpus and the golden writer', () => {
    expect(INPUT_FILES).toEqual(
      expect.arrayContaining([
        'tests/pybot/corpus/ast_programs.py',
        'tests/pybot/corpus/scope_programs.py',
        'scripts/pybot/ast_oracle.py',
        'scripts/pybot/symtable_oracle.py',
        'scripts/pybot/golden.py',
      ])
    );
  });
});

describe('pybot:golden: the manifest is an append-only record of generations', () => {
  const record = { inputs: INPUT_A, digest: digestOf(INPUT_A), goldens: { 'ast.json': 'g1' } };

  it('appends a new generation when the inputs changed and never rewrites an earlier one', () => {
    const first = appendGeneration([], record);
    const changed = { ...record, digest: 'other', goldens: { 'ast.json': 'g2' } };
    const second = appendGeneration(first, changed);
    expect(second).toHaveLength(2);
    expect(second[0]).toBe(first[0]);
  });

  it('appends nothing when the inputs and the goldens are unchanged', () => {
    const first = appendGeneration([], record);
    expect(appendGeneration(first, record)).toBe(first);
  });

  it('reports a stale corpus and a hand-edited golden as separate reasons', () => {
    const generations = appendGeneration([], record);
    expect(staleReasons(generations, record)).toEqual([]);
    const stale = staleReasons(generations, { ...record, digest: 'changed' });
    expect(stale).toHaveLength(1);
    expect(stale[0]).toContain('golden inputs changed');
    const edited = staleReasons(generations, { ...record, goldens: { 'ast.json': 'by hand' } });
    expect(edited[0]).toContain('do not edit by hand');
    expect(staleReasons([], record)[0]).toContain('no generation is recorded');
  });
});

describe('pybot:golden: the committed manifest matches the committed goldens and corpus', () => {
  const generations = readGenerations();

  it('records every generation with a digest that matches its own inputs', () => {
    expect(generations.length).toBeGreaterThan(0);
    for (const generation of generations) {
      expect(generation.digest).toBe(digestOf(generation.inputs));
      expect(generation.python).toBe('3.12');
    }
  });

  it('is current: the corpus and the committed goldens have not changed since the last generation', () => {
    expect(staleReasons(generations, currentRecord())).toEqual([]);
  });
});
