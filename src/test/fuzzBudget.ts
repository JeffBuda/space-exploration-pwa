/**
 * Run-count, seed and timeout knobs for the fast-check suites.
 *
 * The defaults keep the pull-request gate fixed-seed and unchanged. The nightly
 * `fuzz-nightly.yml` job sets FUZZ_RUNS_MULTIPLIER to scale every run count (and timeout)
 * and FUZZ_SEED to a fresh value, so each night explores inputs the PR gate never sees.
 */

function positiveInteger(raw: string | undefined): number {
  const value = Number(raw ?? 1);
  return Number.isInteger(value) && value >= 1 ? value : 1;
}

const RUNS_MULTIPLIER = positiveInteger(process.env.FUZZ_RUNS_MULTIPLIER);

/** The fast-check seed: FUZZ_SEED when set, otherwise the suite's own fixed default. */
export function fuzzSeed(fixedDefault: number): number {
  return Number(process.env.FUZZ_SEED ?? fixedDefault);
}

/** A suite's run count, scaled by FUZZ_RUNS_MULTIPLIER (1 on pull requests). */
export function fuzzRuns(baseRuns: number): number {
  return baseRuns * RUNS_MULTIPLIER;
}

/** A per-test timeout, scaled with the run count so a deeper run keeps its budget. */
export function fuzzTimeout(baseMs: number): number {
  return baseMs * RUNS_MULTIPLIER;
}
