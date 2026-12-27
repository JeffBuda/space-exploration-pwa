#!/usr/bin/env node
/**
 * Rebuilds src/test/shardTimings.json, the weights the CI engine shards are balanced by, from a
 * Vitest JSON report of the node project:
 *
 *   npx vitest run --project=node --coverage --reporter=json --outputFile.json=artifacts/timings.json
 *   node scripts/ci/updateShardTimings.mjs artifacts/timings.json
 *
 * Only files of HEAVY_SECONDS or more are listed; every other file weighs the mean of the rest.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const HEAVY_SECONDS = 3;
const MIN_DEFAULT_SECONDS = 0.1;
const OUTPUT_FILE = 'src/test/shardTimings.json';

const tenths = (value) => Math.round(value * 10) / 10;
const posixRelative = (root, file) => path.relative(root, file).split(path.sep).join('/');

/** `{ defaultSeconds, files }` from the per-file wall time (`endTime - startTime`) in `report`. */
export function buildTimings(report, root) {
  const measured = report.testResults.map((result) => ({
    file: posixRelative(root, result.name),
    seconds: (result.endTime - result.startTime) / 1000,
  }));
  const heavy = measured
    .filter(({ seconds }) => seconds >= HEAVY_SECONDS)
    .sort((a, b) => b.seconds - a.seconds || a.file.localeCompare(b.file));
  const light = measured.filter(({ seconds }) => seconds < HEAVY_SECONDS);
  const lightTotal = light.reduce((sum, { seconds }) => sum + seconds, 0);
  const mean = light.length === 0 ? 1 : lightTotal / light.length;
  return {
    defaultSeconds: Math.max(MIN_DEFAULT_SECONDS, tenths(mean)),
    files: Object.fromEntries(heavy.map(({ file, seconds }) => [file, tenths(seconds)])),
  };
}

function main(reportFile) {
  if (!reportFile)
    throw new Error('usage: node scripts/ci/updateShardTimings.mjs <vitest-json-report>');
  const report = JSON.parse(readFileSync(reportFile, 'utf8'));
  const timings = buildTimings(report, process.cwd());
  writeFileSync(OUTPUT_FILE, `${JSON.stringify(timings, null, 2)}\n`);
  return `${OUTPUT_FILE}: ${Object.keys(timings.files).length} heavy files, default ${timings.defaultSeconds}s`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    console.log(main(process.argv[2]));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
