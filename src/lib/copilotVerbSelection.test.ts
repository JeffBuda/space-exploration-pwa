/**
 * Verb scanning (US-CP-04): exact verb phrases always win; only a clause with no exact
 * verb falls back to bounded typo tolerance, and a typo tied between two commands is
 * reported as ambiguous instead of guessed.
 */
import { describe, it, expect } from 'vitest';
import { scanVerbs, verbHits } from './copilotVerbSelection';

describe('scanVerbs', () => {
  it('reads an exact verb as exact, never as a typo', () => {
    expect(scanVerbs(['status'])).toEqual({
      hits: [{ kind: 'status', index: 0, length: 1, preferBody: false, via: 'exact' }],
      ambiguity: null,
    });
  });

  it.each([
    ['stauts', 'status', 'status'],
    ['crago', 'cargo', 'cargo'],
    ['landd', 'land', 'land'],
    ['orbti', 'orbit', 'orbit'],
  ])('reads the typo "%s" as "%s"', (typed, corrected, kind) => {
    const scan = scanVerbs([typed]);
    expect(scan.ambiguity).toBeNull();
    expect(scan.hits).toEqual([
      {
        kind,
        index: 0,
        length: 1,
        preferBody: false,
        via: 'typo',
        typedVerb: typed,
        correctedVerb: corrected,
      },
    ]);
  });

  it('tolerates two edits in a six-letter typo, within one letter of length', () => {
    expect(scanVerbs(['stxtxs']).hits[0]).toMatchObject({ kind: 'status', via: 'typo' });
  });

  it('does not fuzzy-read an exact clause again', () => {
    const scan = scanVerbs(['scan', 'landd']);
    expect(scan.hits.map((hit) => hit.kind)).toEqual(['scan']);
    expect(scan.hits.every((hit) => hit.via === 'exact')).toBe(true);
  });

  it('reports a typo tied between two commands instead of guessing', () => {
    const scan = scanVerbs(['undok']);
    expect(scan.hits).toEqual([]);
    expect(scan.ambiguity?.typed).toBe('undok');
    expect(new Set(scan.ambiguity?.candidates)).toEqual(new Set(['undo', 'undock']));
  });

  it('never fuzzy-reads words under four letters', () => {
    expect(scanVerbs(['sel']).hits).toEqual([]);
    expect(scanVerbs(['go']).hits).toEqual([]);
    expect(scanVerbs(['di']).hits).toEqual([]);
  });

  it('never fuzzy-reads stopwords, argument noise, or a word that only contains a verb', () => {
    expect(scanVerbs(['system']).hits).toEqual([]);
    expect(scanVerbs(['there']).hits).toEqual([]);
    expect(scanVerbs(['exportt']).hits).toEqual([
      expect.objectContaining({ kind: 'export', via: 'typo' }),
    ]);
  });

  it('never fuzzy-reads a word already known to name an entity', () => {
    expect(scanVerbs(['landd'], new Set(['landd'])).hits).toEqual([]);
    expect(scanVerbs(['landd']).hits).toHaveLength(1);
  });

  it.each([
    [['taek', 'off'], 'takeoff', 'taek off', 'take off'],
    [['claer', 'route'], 'clear_route', 'claer route', 'clear route'],
    [['tkae', 'me', 'to', 'tesla'], 'select', 'tkae me to', 'take me to'],
  ])('reads a typo inside a multi-word verb: "%s"', (tokens, kind, typedVerb, correctedVerb) => {
    const scan = scanVerbs(tokens);
    expect(scan.ambiguity).toBeNull();
    expect(scan.hits[0]).toMatchObject({ kind, via: 'typo', typedVerb, correctedVerb });
  });

  it('keeps verbHits as the hits of the same scan', () => {
    expect(verbHits(['landd'])).toEqual(scanVerbs(['landd']).hits);
    expect(verbHits(['undok'])).toEqual([]);
  });
});
