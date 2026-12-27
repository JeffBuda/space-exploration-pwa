import { describe, expect, it } from 'vitest';
import { codexEntries, codexStatusLine } from './codexView';

describe('codexEntries', () => {
  const entries = codexEntries([1, 3]);

  it('covers all 118 elements, each discovered or unknown', () => {
    expect(entries).toHaveLength(118);
    expect(entries.map((e) => e.status).slice(0, 4)).toEqual([
      'discovered',
      'unknown',
      'discovered',
      'unknown',
    ]);
  });
});

describe('codexStatusLine', () => {
  const [h, he] = codexEntries([1]);

  it('words each state', () => {
    expect(codexStatusLine(h)).toBe('Discovered');
    expect(codexStatusLine(he)).toBe('Not found yet');
  });
});
