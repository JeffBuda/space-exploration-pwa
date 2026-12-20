import { describe, expect, it } from 'vitest';
import { runPyBot } from '../../../tests/pybot/support/fuzzTarget.ts';
import { generateAliasingProgram } from './aliasing.mjs';

const SAMPLE = 400;
const programs = Array.from({ length: SAMPLE }, (_, index) => generateAliasingProgram(8, index));
const everything = programs.join('\n');
const outcomes = programs.map((source) => runPyBot(source));

/** Shapes the aliasing generator must emit (S2-8, L4); each is an independent regex over the source. */
const SHAPES = {
  'a second name': /^\s+[abc] = [abc]$/m,
  'a copy': /^\s+[abc] = list\([abc]\)$/m,
  'an item read': /^\s+[abc] = [abc]\[0\]$/m,
  'a helper that returns its argument': /^\s+[abc] = keep\([abc]\)$/m,
  'a list inside a list': /^\s+[abc] = \[[abc], [abc]\]$/m,
  append: /^\s+[abc]\.append\(\d\)$/m,
  'an augmented list': /^\s+[abc] \+= \[\d\]$/m,
  'an item store': /^\s+[abc]\[0\] = \d$/m,
  'a change through an item': /^\s+[abc]\[0\]\.append\(\d\)$/m,
  extend: /^\s+[abc]\.extend\([abc]\)$/m,
  'an augmented name': /^\s+[abc] \+= [abc]$/m,
  'a change while another statement holds the list': /^\s+[abc] = [abc] \+ \[[abc]\.pop\(\)\]$/m,
  'a loop that changes a list': /^\s+for t in [abc]:$/m,
  'a dict second name': /^\s+[pq] = [pq]$/m,
  'a dict copy': /^\s+[pq] = dict\([pq]\)$/m,
  'a list stored in a dict': /^\s+[pq]\['k'\] = [abc]$/m,
  'a dict update': /^\s+[pq]\.update\([pq]\)$/m,
};

describe('aliasing generator: reproducible from a seed and an index (S2-8, L4)', () => {
  it('gives the same program for the same seed and index', () => {
    expect(generateAliasingProgram(8, 41)).toBe(generateAliasingProgram(8, 41));
  });

  it('gives different programs for different indices and seeds', () => {
    expect(new Set(programs).size).toBeGreaterThan(SAMPLE * 0.9);
    expect(generateAliasingProgram(8, 5)).not.toBe(generateAliasingProgram(9, 5));
  });
});

describe('aliasing generator: every program is Check-valid apart from the aliasing rule (PB-126)', () => {
  it('never produces a program refused for any other reason', () => {
    expect(outcomes.filter((outcome) => outcome.status === 'refused')).toEqual([]);
  });

  it('produces both programs Check accepts and programs only the aliasing rule refuses', () => {
    const count = (status) => outcomes.filter((outcome) => outcome.status === status).length;
    expect(count('aliasing')).toBeGreaterThan(SAMPLE * 0.1);
    expect(count('returned') + count('raised')).toBeGreaterThan(SAMPLE * 0.1);
  });

  it('carries an alias code on every refusal, never a bare refusal', () => {
    outcomes
      .filter((outcome) => outcome.status === 'aliasing')
      .forEach((outcome) => expect(outcome.code.startsWith('alias.')).toBe(true));
  });
});

describe('aliasing generator: every shape appears in a sample (S2-8 coverage)', () => {
  it.each(Object.entries(SHAPES))('emits %s', (_name, pattern) => {
    expect(pattern.test(everything)).toBe(true);
  });

  it('defines main with no parameters and returns the five names', () => {
    expect(programs.every((source) => /^def main\(\):$/m.test(source))).toBe(true);
    expect(programs.every((source) => source.includes('return [a, b, c, p, q]'))).toBe(true);
  });
});
