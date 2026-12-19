/**
 * CPython's MT19937 (Modules/_randommodule.c), as plain data (S2-5, PB-049). A state is the 624 words and the index of the
 * next word, so a save is JSON. Every function returns a new state and none changes the one it was given (PB-125 covers
 * the generator too). Seeding is CPython's `random.seed(int)`, which runs init_by_array over the 32-bit words of the seed.
 */

import { isRecord, lookup } from '../../../lib/records';

const STATE_WORDS = 624;
const SHIFT = 397;
const MATRIX_A = 0x9908b0df;
const UPPER_MASK = 0x80000000;
const LOWER_MASK = 0x7fffffff;
const INIT_GENRAND_SEED = 19650218;
const INIT_FIRST_FACTOR = 1664525;
const INIT_SECOND_FACTOR = 1566083941;
const INIT_GENRAND_FACTOR = 1812433253;
const TWO_TO_THE_32 = 4294967296;
const TWO_TO_THE_53 = 9007199254740992;
/** Words the first twist loop covers: the reference loop runs N - M times before its second loop (624 - 397). */
const FIRST_SEGMENT = 227;

export interface RandomState {
  readonly words: readonly number[];
  readonly index: number;
}

export interface Draw<T> {
  readonly value: T;
  readonly state: RandomState;
}

/** The state after the 624 words are spent: the next draw twists them first. */
const SPENT_INDEX = 624;

function replaceAt(words: readonly number[], index: number, value: number): readonly number[] {
  return words.map((word, position) => (position === index ? value : word));
}

/** The recurrence of init_genrand: each word is a function of the one before it. */
function initGenrand(seed: number): readonly number[] {
  return Array.from({ length: STATE_WORDS - 1 }).reduce<readonly number[]>(
    (words, _, step): readonly number[] => [
      ...words,
      nextSpread(words[words.length - 1], step + 1),
    ],
    [seed >>> 0]
  );
}

function nextSpread(previous: number, index: number): number {
  return (Math.imul(INIT_GENRAND_FACTOR, previous ^ (previous >>> 30)) + index) >>> 0;
}

interface InitStep {
  readonly words: readonly number[];
  readonly i: number;
  readonly j: number;
}

/** One step of init_by_array's first loop: mixes a key word into the state. */
function mixKeyWord(step: InitStep, key: readonly number[]): InitStep {
  const previous = step.words[step.i - 1];
  const mixed = step.words[step.i] ^ Math.imul(previous ^ (previous >>> 30), INIT_FIRST_FACTOR);
  const value = ((mixed >>> 0) + key[step.j] + step.j) >>> 0;
  return advanceInit(
    replaceAt(step.words, step.i, value),
    step.i,
    step.j < key.length - 1 ? step.j + 1 : 0
  );
}

/** One step of init_by_array's second loop: a second mix that subtracts the index. */
function mixIndex(step: InitStep): InitStep {
  const previous = step.words[step.i - 1];
  const mixed = step.words[step.i] ^ Math.imul(previous ^ (previous >>> 30), INIT_SECOND_FACTOR);
  return advanceInit(replaceAt(step.words, step.i, ((mixed >>> 0) - step.i) >>> 0), step.i, step.j);
}

function advanceInit(words: readonly number[], i: number, j: number): InitStep {
  const next = i + 1;
  return next >= STATE_WORDS
    ? { words: replaceAt(words, 0, words[STATE_WORDS - 1]), i: 1, j }
    : { words, i: next, j };
}

function initByArray(key: readonly number[]): readonly number[] {
  const start: InitStep = { words: initGenrand(INIT_GENRAND_SEED), i: 1, j: 0 };
  const mixedKey = Array.from({ length: Math.max(STATE_WORDS, key.length) }).reduce<InitStep>(
    (step) => mixKeyWord(step, key),
    start
  );
  const mixed = Array.from({ length: STATE_WORDS - 1 }).reduce<InitStep>(
    (step) => mixIndex(step),
    mixedKey
  );
  return replaceAt(mixed.words, 0, UPPER_MASK);
}

/** The 32-bit words of a non-negative seed, least significant first, as CPython splits a seed int. */
function seedWords(seed: number): readonly number[] {
  const low = seed % TWO_TO_THE_32;
  const high = Math.floor(seed / TWO_TO_THE_32);
  return high === 0 ? [low] : [low, high];
}

/** `random.seed(seed)` for a non-negative safe integer (PyBot seeds only from the host, PB-049). */
export function seededRandom(seed: number): RandomState {
  return { words: initByArray(seedWords(Math.abs(seed))), index: SPENT_INDEX };
}

/** The MT19937 tempering of one word. */
function temper(word: number): number {
  const first = word ^ (word >>> 11);
  const second = first ^ ((first << 7) & 0x9d2c5680);
  const third = second ^ ((second << 15) & 0xefc60000);
  return (third ^ (third >>> 18)) >>> 0;
}

/**
 * The twist of the 624 words, written as the three segments of the reference loop: a word is only ever computed from
 * words that are already final, so each segment is one map over the segment before it.
 */
function twist(old: readonly number[]): readonly number[] {
  const mix = (k: number): number => twistBits(old[k], old[k + 1]);
  const middleStart = FIRST_SEGMENT;
  const lastStart = 2 * FIRST_SEGMENT;
  const first = Array.from({ length: FIRST_SEGMENT }, (_, k) => (old[k + SHIFT] ^ mix(k)) >>> 0);
  const middle = Array.from(
    { length: FIRST_SEGMENT },
    (_, offset) => (first[offset] ^ mix(offset + middleStart)) >>> 0
  );
  const last = Array.from(
    { length: STATE_WORDS - 1 - lastStart },
    (_, offset) => (middle[offset] ^ mix(offset + lastStart)) >>> 0
  );
  const tail = (middle[SHIFT - 1 - middleStart] ^ twistBits(old[STATE_WORDS - 1], first[0])) >>> 0;
  return [...first, ...middle, ...last, tail];
}

function twistBits(upper: number, lower: number): number {
  const combined = ((upper & UPPER_MASK) | (lower & LOWER_MASK)) >>> 0;
  return ((combined >>> 1) ^ ((lower & 1) === 1 ? MATRIX_A : 0)) >>> 0;
}

/** The next 32-bit word, drawn from the state (genrand_uint32). */
export function drawUint32(state: RandomState): Draw<number> {
  const spent = state.index >= STATE_WORDS;
  const words = spent ? twist(state.words) : state.words;
  const index = spent ? 0 : state.index;
  return { value: temper(words[index]), state: { words, index: index + 1 } };
}

/** `getrandbits(k)` for 1 <= k <= 53: the top k bits of one word, or two little-endian words above 32 bits. */
export function drawBits(state: RandomState, bits: number): Draw<number> {
  if (bits <= 32) {
    const word = drawUint32(state);
    return { value: word.value >>> (32 - bits), state: word.state };
  }
  const low = drawUint32(state);
  const high = drawUint32(low.state);
  const highBits = bits - 32;
  return {
    value: low.value + (high.value >>> (32 - highBits)) * TWO_TO_THE_32,
    state: high.state,
  };
}

/** `random()`: a float in [0, 1) from 53 bits of two words (genrand_res53). */
export function drawFloat(state: RandomState): Draw<number> {
  const high = drawUint32(state);
  const low = drawUint32(high.state);
  const value = ((high.value >>> 5) * 67108864 + (low.value >>> 6)) * (1 / TWO_TO_THE_53);
  return { value, state: low.state };
}

function isWord(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < TWO_TO_THE_32
  );
}

function isWordList(words: unknown): words is readonly number[] {
  return Array.isArray(words) && words.length === STATE_WORDS && words.every(isWord);
}

function isIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= SPENT_INDEX;
}

/** A saved state, checked before use: exactly 624 words of 32 bits and an index from 0 to 624. */
export function randomStateFromJson(value: unknown): RandomState | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const words = lookup(value, 'words');
  const index = lookup(value, 'index');
  return isWordList(words) && isIndex(index) ? { words: [...words], index } : undefined;
}
