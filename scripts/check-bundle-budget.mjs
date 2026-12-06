#!/usr/bin/env node
/**
 * Deterministic static bundle size check for CI.
 *
 * Inspects `dist/assets/*.js` and `dist/assets/*.css` after `npm run build`
 * and fails if any single JS chunk exceeds the configured ceiling.
 *
 * Thresholds are set slightly above current main chunk sizes to catch regressions
 * without being flaky. Logs exact asset sizes for auditability.
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST_DIR = join(process.cwd(), 'dist', 'assets');

// Thresholds (bytes) — set slightly above current observed sizes
// Run `npm run build && node scripts/check-bundle-budget.mjs` to see current sizes
const THRESHOLDS = {
  // Gzipped thresholds (what actually transfers over the network)
  jsGzippedMax: 350 * 1024, // 350 KB gzipped
  cssGzippedMax: 50 * 1024, // 50 KB gzipped

  // Raw thresholds (for reference)
  jsRawMax: 1.2 * 1024 * 1024, // 1.2 MB raw
  cssRawMax: 200 * 1024, // 200 KB raw
};

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function checkBundleBudget() {
  const results = [];
  let passed = true;

  if (!existsSync(DIST_DIR)) {
    results.push('Dist directory not found: ' + DIST_DIR);
    return { passed: false, results };
  }

  const files = readdirSync(DIST_DIR).filter((f) => f.endsWith('.js') || f.endsWith('.css'));

  if (files.length === 0) {
    results.push('No asset files found in dist/assets/');
    return { passed: false, results };
  }

  results.push('Bundle Size Report');
  results.push('='.repeat(60));

  for (const file of files.sort()) {
    const filePath = join(DIST_DIR, file);
    const rawSize = statSync(filePath).size;
    const rawContent = readFileSync(filePath);
    const gzippedSize = gzipSync(rawContent).length;

    const isJs = file.endsWith('.js');
    const gzippedMax = isJs ? THRESHOLDS.jsGzippedMax : THRESHOLDS.cssGzippedMax;
    const rawMax = isJs ? THRESHOLDS.jsRawMax : THRESHOLDS.cssRawMax;

    const gzippedStatus = gzippedSize <= gzippedMax ? 'PASS' : 'FAIL';
    const rawStatus = rawSize <= rawMax ? 'PASS' : 'FAIL';

    if (gzippedSize > gzippedMax || rawSize > rawMax) {
      passed = false;
    }

    results.push(
      '[' +
        gzippedStatus +
        '] ' +
        file.padEnd(50) +
        ' gzipped: ' +
        formatBytes(gzippedSize).padStart(10) +
        ' / ' +
        formatBytes(gzippedMax) +
        '  raw: ' +
        formatBytes(rawSize).padStart(10) +
        ' / ' +
        formatBytes(rawMax)
    );
  }

  results.push('='.repeat(60));
  results.push(passed ? 'All assets within budget' : 'Bundle budget exceeded');

  return { passed, results };
}

const { passed, results } = checkBundleBudget();

for (const line of results) {
  console.log(line);
}

process.exit(passed ? 0 : 1);
