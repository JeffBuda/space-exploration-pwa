#!/usr/bin/env node
// Runs Vitest with a heap of at least 4 GB. `NODE_OPTIONS` reaches the forked test workers too,
// where a flag on the runner alone would not, and a larger heap you already set is kept.

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const MIN_HEAP_MB = 4096;
const HEAP_FLAG = /--max[-_]old[-_]space[-_]size=(\d+)/;
const ALL_HEAP_FLAGS = new RegExp(HEAP_FLAG.source, 'g');

/** `nodeOptions` with a heap of at least `minMb`: unchanged when it already allows that much. */
export function withMinHeap(nodeOptions = '', minMb = MIN_HEAP_MB) {
  const current = Number(HEAP_FLAG.exec(nodeOptions)?.[1] ?? 0);
  if (current >= minMb) return nodeOptions;
  const others = nodeOptions.replace(ALL_HEAP_FLAGS, '').trim();
  return `${others} --max-old-space-size=${minMb}`.trim();
}

export function runVitest(args, env = process.env) {
  const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', ...args], {
    stdio: 'inherit',
    env: { ...env, NODE_OPTIONS: withMinHeap(env.NODE_OPTIONS) },
  });
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(runVitest(process.argv.slice(2)));
}
