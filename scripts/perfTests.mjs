#!/usr/bin/env node
/** Runs the `[perf]` wall-clock checks in their own job (`PERF_TESTS=1`); the default suites never run them. */
import { runVitest } from './runVitest.mjs';

process.exit(
  runVitest(['run', '--project=node', '-t', '\\[perf\\]'], { ...process.env, PERF_TESTS: '1' })
);
