import { describe, expect, it } from 'vitest';
import { codexEntries, codexStatusLine } from './codexView';

describe('codexEntries', () => {
  const entries = codexEntries([1], [2, 3], { 2: { systemName: 'Kepler', energyCost: 4 } });

  it('covers all 118 elements, each discovered, hinted or unknown', () => {
    expect(entries).toHaveLength(118);
    expect(entries.map((e) => e.status).slice(0, 4)).toEqual([
      'discovered',
      'hinted',
      'hinted',
      'unknown',
    ]);
  });

  it('attaches a hint only to a hinted element, and never to one that is not hinted', () => {
    expect(entries[1].hint).toEqual({ systemName: 'Kepler', energyCost: 4 });
    expect(entries[2].hint).toBeNull();
    expect(entries[0].hint).toBeNull();
    expect(entries[3].hint).toBeNull();
  });

  it('lets a discovered element win over a hint', () => {
    expect(codexEntries([2], [2])[1].status).toBe('discovered');
  });
});

describe('codexStatusLine', () => {
  const [h, he, li, be] = codexEntries([1], [2, 3, 4], {
    2: { systemName: 'Kepler', energyCost: 4 },
    4: { systemName: 'Born', energyCost: null },
  });

  it('words each state, with the cost only when a known route reaches the system', () => {
    expect(codexStatusLine(h)).toBe('Discovered');
    expect(codexStatusLine(he)).toBe('Hinted in Kepler · 4 EN');
    expect(codexStatusLine(li)).toBe('Hinted nearby');
    expect(codexStatusLine(be)).toBe('Hinted in Born');
    const [, , , , b] = codexEntries([], []);
    expect(codexStatusLine(b)).toBe('Not hinted by any system you have found yet');
  });
});
