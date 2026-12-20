#!/usr/bin/env node
/** Runs the `[perf]` wall-clock checks in their own job (`PERF_TESTS=1`); the default suites never run them. */
import { spawnSync } from 'node:child_process';

const result = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', '--project=node', '-t', '\\[perf\\]'],
  {
    stdio: 'inherit',
    env: { ...process.env, PERF_TESTS: '1' },
  }
);
process.exit(result.status ?? 1);
