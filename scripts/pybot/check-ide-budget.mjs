import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

/** Soft budget for the PyBotIDE JavaScript and CSS, gzipped (IDE.md). KB here is 1024 bytes. */
export const SOFT_BUDGET_BYTES = 400 * 1024;
const IDE_BUILD_DIR = 'dist/pybot-ide';
const COUNTED_FILE = /\.(js|css)$/;

/** Totals the gzipped JS and CSS entries; HTML, maps and images are not counted. */
export function summarizeIdeBundle(entries) {
  const counted = entries.filter((entry) => COUNTED_FILE.test(entry.path));
  const totalBytes = counted.reduce((sum, entry) => sum + entry.gzipBytes, 0);
  return {
    totalBytes,
    overSoftBudget: totalBytes > SOFT_BUDGET_BYTES,
    files: counted.map((entry) => entry.path),
  };
}

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

export function measureBundle(dir) {
  return filesUnder(dir).map((path) => ({
    path: relative(dir, path).split(sep).join('/'),
    gzipBytes: gzipSync(readFileSync(path)).length,
  }));
}

function main(dir) {
  const summary = summarizeIdeBundle(measureBundle(dir));
  const kilobytes = (summary.totalBytes / 1024).toFixed(1);
  console.log(`PyBotIDE gzipped JS and CSS: ${kilobytes} KB (soft budget 400 KB)`);
  if (summary.overSoftBudget) {
    console.warn('WARN: PyBotIDE is over its soft size budget. The build still passes.');
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(IDE_BUILD_DIR);
}
