// The differential run (S2-7): generate programs, run each under CPython and PyBot, classify, and minimise the first
// failures. The two oracles are passed in, so the run is testable without Python or the VM.

import { classify, isFailure } from './compare.mjs';
import { generateProgram } from './generator.mjs';
import { shrinkSource } from './shrink.mjs';

const KINDS = ['match', 'permitted', 'aliasing', 'spared', 'refused', 'generator', 'mismatch'];

/**
 * @param {object} options
 * @param {number} options.count programs to generate, indices 0 to count - 1
 * @param {number} options.seed the generator seed
 * @param {number} [options.keepMatches] how many matching programs to return, for the committed sample
 * @param {(seed: number, index: number) => string} [options.generate] the program generator (default: the general one)
 * @param {(sources: string[]) => object[]} options.runCPython CPython outcomes, one per source, in order
 * @param {(source: string) => object} options.runPyBot the PyBot outcome of one source
 */
export function runDifferential({
  count,
  seed,
  keepMatches = 0,
  maxShrinkCandidates = 2000,
  generate = generateProgram,
  runCPython,
  runPyBot,
}) {
  const sources = Array.from({ length: count }, (_, index) => generate(seed, index));
  const cpython = runCPython(sources);
  const verdicts = sources.map((source, index) => ({
    index,
    source,
    ...classify(cpython[index], runPyBot(source)),
  }));
  const failures = verdicts
    .filter((verdict) => isFailure(verdict.kind))
    .map((failure) => ({
      ...failure,
      minimised: shrinkSource(
        failure.source,
        (candidates) => {
          const outcomes = runCPython(candidates);
          return candidates.map(
            (candidate, index) =>
              classify(outcomes[index], runPyBot(candidate)).kind === failure.kind
          );
        },
        { maxCandidates: maxShrinkCandidates }
      ),
    }));
  return {
    count,
    seed,
    tally: Object.fromEntries(
      KINDS.map((kind) => [kind, verdicts.filter((verdict) => verdict.kind === kind).length])
    ),
    failures,
    matched: verdicts
      .filter((verdict) => verdict.kind === 'match')
      .slice(0, keepMatches)
      .map(({ index, source }) => ({ index, source })),
  };
}
