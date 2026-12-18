/**
 * Stryker mutation testing configuration for the Space Exploration PWA engine.
 *
 * Scope: pure game logic with zero React/DOM dependencies: `src/engine/`, `src/minigames/`
 * and the PyBot functional core `src/pybot/`.
 * This configuration uses Vitest as the test runner with incremental mode for fast feedback.
 */
export default {
  // Run in the Node environment (engine tests are pure TS)
  testRunner: 'vitest',
  vitest: {
    configFile: 'vite.config.ts',
  },

  // Mutate only pure game-logic source files (exclude tests, type-only and generated files)
  mutate: [
    'src/engine/**/*.ts',
    '!src/engine/**/*.test.ts',
    '!src/engine/**/*.types.ts',
    '!src/engine/**/*.contracts.ts',
    'src/minigames/**/*.ts',
    '!src/minigames/**/*.test.ts',
    '!src/minigames/**/types.ts',
    'src/pybot/**/*.ts',
    '!src/pybot/**/*.test.ts',
    '!src/pybot/**/*.generated.ts',
  ],

  // Incremental mode: only re-mutate changed files since last run
  incremental: true,
  incrementalFile: '.stryker-tmp/incremental.json',

  // Reporters: clear-text for human-readable output, progress for CI
  reporters: ['clear-text', 'progress'],

  // Non-blocking baseline thresholds (report exact score in the code review bundle)
  thresholds: {
    high: 80,
    low: 65,
    break: null,
  },

  // The Vitest runner forces one worker and instruments every file, so the initial full run
  // takes ~7 minutes (2.4k tests) and trips Stryker's 5-minute default.
  dryRunTimeoutMinutes: 20,

  // Concurrency: use half the cores to avoid OOM on large mutation runs
  concurrency: Math.max(1, Math.floor((navigator?.hardwareConcurrency ?? 4) / 2)),

  // Ignore static mutants (mutants that don't change runtime behavior) for speed
  ignoreStatic: true,

  // Temp directory for instrumented files
  tempDirName: '.stryker-tmp',

  // Coverage analysis: only consider mutants covered by tests
  coverageAnalysis: 'perTest',

  // Log level
  logLevel: 'info',
};
