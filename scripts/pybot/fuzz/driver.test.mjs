import { describe, expect, it } from 'vitest';
import { generateProgram } from './generator.mjs';
import { runDifferential } from './driver.mjs';

const same = { status: 'returned', value: { type: 'int', value: '1' }, printed: '', error: null };
const budget = {
  status: 'raised',
  value: null,
  printed: '',
  error: { type: 'BudgetExceeded', line: 2 },
};
const refusal = { status: 'refused', printed: '', error: null, message: 'no', line: 2 };
const wrong = { status: 'returned', value: { type: 'int', value: '2' }, printed: '', error: null };

/** CPython stand-in: every program returns 1, as if every run agreed. */
const cpythonAgrees = (sources) => sources.map(() => same);

describe('runDifferential: counts every program once (S2-7)', () => {
  it('reports every program as a match when both sides agree', () => {
    const report = runDifferential({
      count: 40,
      seed: 7,
      runCPython: cpythonAgrees,
      runPyBot: () => same,
    });
    expect(report.tally).toEqual({
      match: 40,
      permitted: 0,
      aliasing: 0,
      spared: 0,
      refused: 0,
      generator: 0,
      mismatch: 0,
    });
    expect(report.failures).toEqual([]);
  });

  it('counts resource faults as permitted, not as failures', () => {
    const report = runDifferential({
      count: 10,
      seed: 7,
      runCPython: cpythonAgrees,
      runPyBot: () => budget,
    });
    expect(report.tally.permitted).toBe(10);
    expect(report.failures).toEqual([]);
  });

  it('keeps the tally summing to the count', () => {
    const report = runDifferential({
      count: 30,
      seed: 7,
      runCPython: cpythonAgrees,
      runPyBot: (source) => (source.length % 3 === 0 ? wrong : same),
    });
    const total = Object.values(report.tally).reduce((sum, value) => sum + value, 0);
    expect(total).toBe(30);
  });
});

describe('runDifferential: a difference is reported with its index and a minimised source (S2-7)', () => {
  const target = generateProgram(7, 2);

  it('names the index and kind of a program whose value differs', () => {
    const report = runDifferential({
      count: 5,
      seed: 7,
      runCPython: cpythonAgrees,
      runPyBot: (source) => (source === target ? wrong : same),
    });
    expect(report.failures.map((item) => [item.index, item.kind])).toEqual([[2, 'mismatch']]);
  });

  it('gives a minimised source that still fails and is no longer than the original', () => {
    const report = runDifferential({
      count: 60,
      seed: 7,
      runCPython: cpythonAgrees,
      runPyBot: (source) => (source.includes('h0(') ? wrong : same),
    });
    const failure = report.failures.find((item) => item.minimised.includes('h0('));
    expect(failure).toBeDefined();
    expect(failure.minimised.split('\n').length).toBeLessThan(failure.source.split('\n').length);
  });

  it('reports a program Check refuses as a refused failure', () => {
    const report = runDifferential({
      count: 4,
      seed: 7,
      runCPython: cpythonAgrees,
      runPyBot: (source) => (source === generateProgram(7, 1) ? refusal : same),
    });
    expect(report.failures.map((item) => item.kind)).toEqual(['refused']);
  });
});

describe('runDifferential: keeps matching programs for the corpus sample', () => {
  it('returns the first matching programs with their indices, and no more than asked', () => {
    const report = runDifferential({
      count: 12,
      seed: 7,
      keepMatches: 3,
      runCPython: cpythonAgrees,
      runPyBot: () => same,
    });
    expect(report.matched.map((item) => item.index)).toEqual([0, 1, 2]);
    expect(report.matched[0].source).toBe(generateProgram(7, 0));
  });
});
