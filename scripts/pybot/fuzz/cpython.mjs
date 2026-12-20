// Runs a batch of programs under CPython 3.12 for the differential fuzzer (S2-7). One child process per batch, so a
// 5,000-program run costs one interpreter start, not 5,000.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORACLE = join(dirname(fileURLToPath(import.meta.url)), 'cpython_oracle.py');

/** The CPython outcome of each source, in order. Throws if Python 3.12 cannot run the batch. */
export function runCPythonBatch(sources) {
  const result = spawnSync('python3', ['-B', ORACLE], {
    input: JSON.stringify(sources),
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 512,
  });
  if (result.error) {
    throw new Error(`pybot:fuzz:diff: could not run python3: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`pybot:fuzz:diff: the CPython oracle failed: ${result.stderr.trim()}`);
  }
  return JSON.parse(result.stdout);
}
