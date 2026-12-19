import { describe, expect, it } from 'vitest';
import { drawBits, drawFloat, drawUint32, randomStateFromJson, seededRandom } from './mersenne';

/**
 * Charter S2-5, the generator (L1; PB-049, LANGUAGE.md section 6). The generator is CPython's MT19937, seeded the way
 * `random.seed(int)` seeds it (init_by_array over the 32-bit words of the seed), and each call draws the words CPython
 * draws, in the same order.
 * Behaviours: seeds 0, 42 and 1 give CPython's first draws; a seed above 2^32 uses two key words; getrandbits takes the
 * top bits of one word for k up to 32 and assembles little-endian words above that; random() is 53 bits from two words.
 * Non-behaviours: a draw never changes the state it was given, so a state can be kept and replayed.
 * Hostile: the largest safe integer as a seed, and a draw from a state at the end of its 624 words.
 * Oracle: values printed by CPython 3.12.10 from random.Random(seed).
 */

describe('seeding matches random.seed(int) in CPython', () => {
  it('gives CPython random() values for seed 0', () => {
    const first = drawFloat(seededRandom(0));
    const second = drawFloat(first.state);
    expect([first.value, second.value]).toEqual([0.8444218515250481, 0.7579544029403025]);
  });

  it('gives CPython random() for seed 42', () => {
    expect(drawFloat(seededRandom(42)).value).toBe(0.6394267984578837);
  });

  it('starts from the end of the 624 words, so the first draw twists them', () => {
    const state = seededRandom(0);
    expect({ words: state.words.length, index: state.index }).toEqual({ words: 624, index: 624 });
  });

  it('uses two key words for a seed above 2^32, as CPython does', () => {
    const first = drawUint32(seededRandom(2 ** 40 + 5));
    expect(first.value).toBe(2166296868);
    expect(drawUint32(first.state).value).toBe(2220160828);
  });
});

describe('getrandbits draws the words CPython draws, in order', () => {
  it('takes the top k bits of one word for k up to 32', () => {
    const first = drawBits(seededRandom(1), 32);
    expect(first.value).toBe(577090037);
    expect(drawBits(first.state, 8).value).toBe(145);
  });

  it('assembles two little-endian words for k above 32', () => {
    const first = drawBits(seededRandom(1), 32);
    const second = drawBits(first.state, 8);
    const wide = drawBits(second.state, 40);
    expect(wide.value).toBe(884107995871);
    expect(drawBits(wide.state, 53).value).toBe(568416432208836);
  });
});

describe('a state is plain data and a draw never changes it', () => {
  it('returns the same first value when the same state is drawn from twice', () => {
    const start = seededRandom(0);
    expect(drawUint32(start).value).toBe(drawUint32(start).value);
  });

  it('leaves the state it was given with the same words and index', () => {
    const start = seededRandom(9);
    const before = JSON.stringify(start);
    drawFloat(start);
    expect(JSON.stringify(start)).toBe(before);
  });

  it('survives a JSON round trip with the same next draw', () => {
    const start = drawFloat(seededRandom(3)).state;
    const restored = randomStateFromJson(JSON.parse(JSON.stringify(start)));
    expect(restored).toEqual(start);
    expect(restored === undefined ? undefined : drawFloat(restored).value).toBe(
      drawFloat(start).value
    );
  });
});

describe('a saved state is validated before it is used', () => {
  it('accepts a state saved straight after seeding, at index 624, and draws the same next word', () => {
    const fresh = seededRandom(5);
    const restored = randomStateFromJson(JSON.parse(JSON.stringify(fresh)));
    expect(restored).toEqual(fresh);
    expect(restored === undefined ? undefined : drawUint32(restored).value).toBe(
      drawUint32(fresh).value
    );
  });

  it('rejects a saved state with 623 words', () => {
    const { words } = seededRandom(1);
    expect(randomStateFromJson({ words: words.slice(1), index: 624 })).toBeUndefined();
  });

  it('rejects a word outside the 32-bit range, or an index past 624', () => {
    const { words } = seededRandom(1);
    expect(
      randomStateFromJson({ words: [2 ** 32, ...words.slice(1)], index: 624 })
    ).toBeUndefined();
    expect(randomStateFromJson({ words, index: 625 })).toBeUndefined();
  });

  it('rejects anything that is not a state at all', () => {
    expect(randomStateFromJson(null)).toBeUndefined();
    expect(randomStateFromJson('seed 0')).toBeUndefined();
  });
});

describe('the largest safe seed is accepted', () => {
  it('seeds from 2^53 - 1 without losing a word', () => {
    const state = seededRandom(Number.MAX_SAFE_INTEGER);
    expect(state.words.every((word) => Number.isInteger(word) && word >= 0 && word < 2 ** 32)).toBe(
      true
    );
  });
});
