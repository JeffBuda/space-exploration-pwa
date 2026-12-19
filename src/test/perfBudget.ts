/**
 * Wall-clock checks are `[perf]` tests. They run only in the perf job (`npm run test:perf`, which
 * sets PERF_TESTS=1), never in the default suites: a timing on a shared CI runner is noise there.
 */
export const PERF_TESTS = process.env.PERF_TESTS === '1';
