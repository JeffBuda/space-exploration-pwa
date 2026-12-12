import { describe, expect, it } from 'vitest';
import { segmentRequest } from './copilotClauses';

/** The clause texts, with their links and conditions, so each case reads as one line. */
function shape(line: string) {
  const { clauses, unsupported } = segmentRequest(line);
  return {
    clauses: clauses.map((clause) => [clause.text, clause.link, clause.condition]),
    unsupported,
  };
}

describe('segmenting compound requests', () => {
  it('keeps a single request whole', () => {
    expect(shape('Show my energy')).toEqual({
      clauses: [['Show my energy', 'start', null]],
      unsupported: null,
    });
  });

  it.each([
    [
      'Tell me about Tesla and then show my energy',
      [
        ['Tell me about Tesla', 'start', null],
        ['show my energy', 'then', null],
      ],
    ],
    [
      'Show my energy and cargo',
      [
        ['Show my energy', 'start', null],
        ['cargo', 'and', null],
      ],
    ],
    [
      'Buy 2 recon probes, but do not spend more than 500 credits',
      [
        ['Buy 2 recon probes', 'start', null],
        ['do not spend more than 500 credits', 'and', null],
      ],
    ],
  ])('splits "%s" on its links', (line, clauses) => {
    expect(shape(line).clauses).toEqual(clauses);
  });

  it('reads ", not" and "but not" as an exclusion', () => {
    expect(shape('Go to Mars, not Venus')).toEqual({
      clauses: [
        ['Go to Mars', 'start', null],
        ['Venus', 'exclude', null],
      ],
      unsupported: null,
    });
    expect(shape('Go to Mars but not Venus').clauses[1]).toEqual(['Venus', 'exclude', null]);
  });

  it('does not treat "do not" as an exclusion', () => {
    expect(shape('Do not warp').clauses).toEqual([['Do not warp', 'start', null]]);
  });

  it('keeps decimal numbers whole', () => {
    expect(shape('Buy 2.5 iron and show my energy').clauses[0]).toEqual([
      'Buy 2.5 iron',
      'start',
      null,
    ]);
  });

  it('opens a new sentence at a full stop and keeps its own link', () => {
    expect(shape('Show my energy. Where am I?').clauses).toEqual([
      ['Show my energy', 'start', null],
      ['Where am I', 'start', null],
    ]);
  });

  it('keeps a line with an odd number of quotes whole', () => {
    expect(shape('Go to "Mars. Venus').clauses).toEqual([['Go to "Mars. Venus', 'start', null]]);
  });

  it('gates the last clause before "if"', () => {
    expect(shape('Go to Tesla if I have enough energy')).toEqual({
      clauses: [['Go to Tesla', 'start', 'I have enough energy']],
      unsupported: null,
    });
  });

  it('opens with the condition in "if X, Y", and gates everything after the comma', () => {
    expect(shape('Check my energy, and if I have enough, warp')).toEqual({
      clauses: [
        ['Check my energy', 'start', null],
        ['warp', 'and', 'I have enough'],
      ],
      unsupported: null,
    });
  });

  it('reports "unless" as unsupported and keeps the sentence whole', () => {
    expect(shape('Unless we are landed, scan')).toEqual({
      clauses: [['Unless we are landed, scan', 'start', null]],
      unsupported: 'unless',
    });
  });

  it('reports a second "if" as unsupported', () => {
    expect(shape('If I have enough, warp if I am here').unsupported).toBe('more than one if');
  });

  it('splits a bare "then" into its own sequenced clause', () => {
    expect(shape('Check probes, then buy 2 survey probes')).toEqual({
      clauses: [
        ['Check probes', 'start', null],
        ['buy 2 survey probes', 'then', null],
      ],
      unsupported: null,
    });
  });

  it('keeps words that only contain a link word whole', () => {
    expect(shape('Scan the androids').clauses).toEqual([['Scan the androids', 'start', null]]);
  });
});
