import { describe, expect, it } from 'vitest';
import { shrinkSource } from './shrink.mjs';

const lines = (count) => Array.from({ length: count }, (_, index) => `line ${index}`);

/** A one-at-a-time predicate as the batch judge the shrinker takes. */
const batched = (predicate) => (candidates) => candidates.map((text) => predicate(text));

describe('shrinkSource: minimises a failing program line by line (S2-7)', () => {
  it('reduces a program to the one line that makes it fail', () => {
    const source = [...lines(30), 'BAD', ...lines(12)].join('\n');
    expect(
      shrinkSource(
        source,
        batched((text) => text.includes('BAD'))
      )
    ).toBe('BAD');
  });

  it('keeps every line that the failure needs, in their original order', () => {
    const source = [...lines(20), 'FIRST', ...lines(9), 'SECOND', ...lines(4)].join('\n');
    const predicate = (text) =>
      text.indexOf('FIRST') >= 0 && text.indexOf('SECOND') > text.indexOf('FIRST');
    expect(shrinkSource(source, batched(predicate))).toBe('FIRST\nSECOND');
  });

  it('only ever returns a program the predicate accepts as failing', () => {
    const source = [...lines(16), 'KEY', ...lines(7)].join('\n');
    const predicate = (text) => text.includes('KEY');
    expect(predicate(shrinkSource(source, batched(predicate)))).toBe(true);
  });

  it('tests no more candidates than its budget allows', () => {
    const source = lines(200).join('\n');
    let tested = 0;
    let calls = 0;
    shrinkSource(
      source,
      (candidates) => {
        calls += 1;
        tested += candidates.length;
        return candidates.map(() => calls === 1);
      },
      { maxCandidates: 25 }
    );
    expect(tested).toBe(25);
  });

  it('splits a kept round into one part fewer, as delta debugging does', () => {
    const source = lines(100);
    source[10] = 'A';
    source[90] = 'B';
    const sizes = [];
    shrinkSource(source.join('\n'), (candidates) => {
      sizes.push(candidates.length);
      return candidates.map(
        (text) => text.split('\n').includes('A') && text.split('\n').includes('B')
      );
    });
    expect(sizes.slice(0, 4)).toEqual([1, 2, 4, 3]);
  });

  it('is deterministic: the same input gives the same minimum', () => {
    const source = [...lines(25), 'MARK', ...lines(3)].join('\n');
    const predicate = batched((text) => text.includes('MARK'));
    expect(shrinkSource(source, predicate)).toBe(shrinkSource(source, predicate));
  });

  it('returns the source unchanged when it does not fail to begin with', () => {
    const source = lines(5).join('\n');
    expect(
      shrinkSource(
        source,
        batched(() => false)
      )
    ).toBe(source);
  });

  it('tests the candidates of a round as one batch, so a minimisation costs few interpreter starts', () => {
    const source = [...lines(40), 'MARK'].join('\n');
    let batches = 0;
    const predicate = (candidates) => {
      batches += 1;
      return candidates.map((text) => text.includes('MARK'));
    };
    expect(shrinkSource(source, predicate)).toBe('MARK');
    expect(batches).toBeLessThanOrEqual(10);
  });
});
