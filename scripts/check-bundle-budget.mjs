#!/usr/bin/env node
/**
 * Deterministic static bundle size check for CI.
 *
 * Inspects `dist/assets/*.js` and `dist/assets/*.css` after `npm run build` and fails when a chunk
 * is over its budget. The entry chunk (`index-*.js`) has its own ceiling, every other JS chunk (a
 * lazy game screen, a vendor split) a smaller one, and every JS chunk must be in the service
 * worker's precache list so a lazy game still loads offline.
 *
 * Thresholds are set slightly above current sizes to catch regressions without being flaky. Logs
 * exact asset sizes for auditability.
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { pybotBundleProblems, readDistTexts } from './guards/pybotBundleProof.mjs';
import { parseGates } from './guards/pybotScopeGuard.mjs';

const KB = 1024;

export const THRESHOLDS = {
  /**
   * The entry chunk, gzipped: what a first visit transfers before any game opens. The service
   * worker precaches every chunk, so this costs one download on a new device plus the time to
   * parse the entry at each launch; it is a regression tripwire, not a platform limit.
   */
  entryGzippedMax: 700 * KB,
  /** The lazy-loaded in-game CodeMirror editor chunk, gzipped (never in the entry chunk). */
  editorChunkGzippedMax: 180 * KB,
  /** Any other JS chunk, gzipped: a lazy game screen or a split-out library. */
  chunkGzippedMax: 40 * KB,
  cssGzippedMax: 50 * KB,
  jsRawMax: 2.3 * KB * KB,
  cssRawMax: 200 * KB,
};

export const isEntry = (file) => /^index-.*\.js$/.test(file);
export const isEditorChunk = (file) => /^PyBotCodeEditor-.*\.js$/.test(file);

export function budgetFor(file) {
  if (!file.endsWith('.js')) {
    return { gzippedMax: THRESHOLDS.cssGzippedMax, rawMax: THRESHOLDS.cssRawMax };
  }
  const gzippedMax = isEntry(file)
    ? THRESHOLDS.entryGzippedMax
    : isEditorChunk(file)
      ? THRESHOLDS.editorChunkGzippedMax
      : THRESHOLDS.chunkGzippedMax;
  return { gzippedMax, rawMax: THRESHOLDS.jsRawMax };
}

function formatBytes(bytes) {
  if (bytes < KB) return bytes + ' B';
  if (bytes < KB * KB) return (bytes / KB).toFixed(1) + ' KB';
  return (bytes / (KB * KB)).toFixed(2) + ' MB';
}

/** The JS chunk names a service worker script precaches (`assets/<name>.js`). */
export function precachedChunks(serviceWorkerSource) {
  return new Set(
    [...serviceWorkerSource.matchAll(/assets\/([A-Za-z0-9_.-]+\.js)/g)].map((m) => m[1])
  );
}

/** The report lines and the verdict for `assets` (`{ name, raw, gzipped }`) and the precached JS names. */
export function evaluateBudget(assets, precached) {
  const lines = ['Bundle Size Report', '='.repeat(60)];
  let passed = true;
  for (const { name, raw, gzipped } of [...assets].sort((a, b) => a.name.localeCompare(b.name))) {
    const { gzippedMax, rawMax } = budgetFor(name);
    const inBudget = gzipped <= gzippedMax && raw <= rawMax;
    const missing = name.endsWith('.js') && !precached.has(name);
    if (!inBudget || missing) passed = false;
    lines.push(
      `[${inBudget ? 'PASS' : 'FAIL'}] ${name.padEnd(50)} gzipped: ${formatBytes(gzipped).padStart(10)} / ${formatBytes(gzippedMax)}  raw: ${formatBytes(raw).padStart(10)} / ${formatBytes(rawMax)}`
    );
    if (missing) lines.push(`[FAIL] ${name} is not in the service worker precache`);
  }
  lines.push('='.repeat(60), passed ? 'All assets within budget' : 'Bundle budget exceeded');
  return { passed, lines };
}

function readAssets(dir) {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.js') || file.endsWith('.css'))
    .map((name) => ({
      name,
      raw: statSync(join(dir, name)).size,
      gzipped: gzipSync(readFileSync(join(dir, name))).length,
    }));
}

function main() {
  const dist = join(process.cwd(), 'dist');
  const assetsDir = join(dist, 'assets');
  if (!existsSync(assetsDir)) {
    console.log('Dist directory not found: ' + assetsDir);
    return 1;
  }
  const assets = readAssets(assetsDir);
  if (assets.length === 0) {
    console.log('No asset files found in dist/assets/');
    return 1;
  }
  const worker = join(dist, 'sw.js');
  if (!existsSync(worker)) {
    console.log('Service worker not found: ' + worker);
    return 1;
  }
  const gates = parseGates(readFileSync(join(process.cwd(), 'docs/pybot/GATES.md'), 'utf8'));
  const proof = pybotBundleProblems(readDistTexts(dist), {
    gatesApproved: gates.G1 === 'approved',
    g2Approved: gates.G2 === 'approved',
  });
  if (proof.length > 0) {
    proof.forEach((line) => {
      console.log(`[FAIL] ${line}`);
    });
    return 1;
  }
  const { passed, lines } = evaluateBudget(assets, precachedChunks(readFileSync(worker, 'utf8')));
  lines.forEach((line) => {
    console.log(line);
  });
  return passed ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
