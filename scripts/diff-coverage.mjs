#!/usr/bin/env node
/**
 * Diff-line coverage gate (TD-007).
 *
 * Fails when fewer than `--fail-under` percent of the *executable lines that
 * were added or modified* relative to `--compare-branch` are covered by the
 * unit tests, according to an lcov report from `npm run test:coverage`.
 *
 *   node scripts/diff-coverage.mjs coverage/lcov.info \
 *     --compare-branch=origin/main --fail-under=85
 *
 * `--compare-branch` defaults to origin/$GITHUB_BASE_REF on a pull_request run and to
 * origin/main otherwise, so a stacked PR is measured against the branch it targets.
 *
 * Same CLI contract as Python's `diff-cover` (the npm package named
 * `diff-coverage` has a different, file-level CLI that cannot read lcov), with
 * no extra runtime dependency:
 *  - the diff is `merge-base(compare-branch, HEAD)` vs the working tree, so
 *    committed, staged and unstaged edits are all measured;
 *  - only lines that appear in the lcov report (`DA:` records) count: comments,
 *    types, blank lines and files excluded from coverage are ignored;
 *  - a diff with no measurable lines passes.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { resolveBaseRef } from './baseRef.mjs';
import { GIT_EXECUTABLE } from './guards/shared.mjs';

const DEFAULT_THRESHOLD = 85;

function parseArgs(argv) {
  // Without --compare-branch the base is the PR's target (GITHUB_BASE_REF), else main.
  const options = { lcovPath: 'coverage/lcov.info', compareBranch: resolveBaseRef() };
  let threshold = DEFAULT_THRESHOLD;
  for (const arg of argv) {
    if (arg.startsWith('--compare-branch=')) options.compareBranch = arg.split('=')[1];
    else if (arg.startsWith('--fail-under=')) threshold = Number(arg.split('=')[1]);
    else if (!arg.startsWith('--')) options.lcovPath = arg;
    else throw new Error(`Unknown option: ${arg}`);
  }
  if (!Number.isFinite(threshold)) throw new Error('--fail-under must be a number');
  return { ...options, threshold };
}

/** Repo-relative, forward-slash path (lcov written on Windows uses backslashes). */
const toRepoPath = (file, root) =>
  path
    .relative(root, path.resolve(root, file.split('\\').join('/')))
    .split(path.sep)
    .join('/');

/** lcov text -> Map<repo-relative file, Map<line, hits>>. */
function parseLcov(text, root) {
  const files = new Map();
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.startsWith('SF:')) {
      current = new Map();
      files.set(toRepoPath(raw.slice(3), root), current);
    } else if (raw.startsWith('DA:') && current) {
      const [line, hits] = raw.slice(3).split(',');
      current.set(Number(line), Number(hits));
    } else if (raw === 'end_of_record') {
      current = null;
    }
  }
  return files;
}

/** `git diff -U0` text -> Map<repo-relative file, added line numbers>. */
function parseDiff(text) {
  const changed = new Map();
  let file = null;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.startsWith('+++ ')) {
      file = raw.startsWith('+++ b/') ? raw.slice(6) : null;
      if (file) changed.set(file, []);
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(raw);
    if (hunk && file) {
      const start = Number(hunk[1]);
      const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
      for (let i = 0; i < count; i += 1) changed.get(file).push(start + i);
    }
  }
  return changed;
}

/** Per-file `{ covered, measured, missed }` over changed lines present in lcov. */
function measure(lcov, changed) {
  const rows = [];
  for (const [file, lines] of changed) {
    const hits = lcov.get(file);
    if (!hits) continue;
    const measured = lines.filter((line) => hits.has(line));
    const missed = measured.filter((line) => hits.get(line) === 0);
    if (measured.length > 0) {
      rows.push({
        file,
        measured: measured.length,
        covered: measured.length - missed.length,
        missed,
      });
    }
  }
  return rows;
}

const git = (args, cwd) =>
  execFileSync(GIT_EXECUTABLE, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function main() {
  const { lcovPath, compareBranch, threshold } = parseArgs(process.argv.slice(2));
  const root = git(['rev-parse', '--show-toplevel'], process.cwd()).trim();
  const base = git(['merge-base', compareBranch, 'HEAD'], root).trim();
  const diff = git(['diff', '-U0', '--no-color', '--no-ext-diff', base, '--', 'src'], root);
  const rows = measure(
    parseLcov(readFileSync(path.resolve(lcovPath), 'utf8'), root),
    parseDiff(diff)
  );

  const measured = rows.reduce((sum, row) => sum + row.measured, 0);
  const covered = rows.reduce((sum, row) => sum + row.covered, 0);
  const percent = measured === 0 ? 100 : (covered / measured) * 100;

  console.log(`Diff coverage vs ${compareBranch} (merge-base ${base.slice(0, 8)})`);
  for (const row of rows) {
    const pct = ((row.covered / row.measured) * 100).toFixed(1);
    const missed = row.missed.length > 0 ? `  missing: ${row.missed.join(', ')}` : '';
    console.log(`  ${row.file}: ${pct}% (${row.covered}/${row.measured})${missed}`);
  }
  console.log(`Total: ${percent.toFixed(1)}% (${covered}/${measured} changed executable lines)`);

  if (percent < threshold) {
    console.error(`FAIL: diff coverage ${percent.toFixed(1)}% is below ${threshold}%`);
    process.exit(1);
  }
  console.log(`PASS: >= ${threshold}%`);
}

main();
