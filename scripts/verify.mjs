#!/usr/bin/env node
// Runs the CLAUDE.md Pre-Completion Checklist in one pass with short output.
//
//   npm run verify                      compare against origin/main
//   npm run verify -- --base=<branch>   stacked PR: compare against its base branch
//   npm run verify -- --full            run every gate even for a docs-only change
//   npm run check:fast                  the static gates only (--fast), before every push
//
// A documentation-only change (the classifier in scripts/classify-changes.mjs reports no code
// category: Markdown, docs/ and agent-skill files only) runs just the minimum gates: format check and
// guards. Any doubt (empty diff, unknown base) runs the full suite.
// The static gates run first, then the tests, so the two never compete for CPU. Every gate runs even
// when another one fails, so one run reports every failure. A passing gate is memoized by the git tree
// hash (scripts/gateMemo.mjs): an unchanged tree skips it, and check:fast and verify share the memo.
// The console prints one line per gate and the failing lines of each failed gate. Full logs are in
// artifacts/verify/<gate>.log; artifacts/verify/summary.json lists every gate and each failing test.

import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { classify } from './classify-changes.mjs';
import { createMemo, currentBranch, memoKey, treeHash } from './gateMemo.mjs';
import { GIT_EXECUTABLE } from './guards/shared.mjs';
import { readFailingTests } from './vitestReport.mjs';

export const DEFAULT_BASE = 'origin/main';
export const LOG_DIR = 'artifacts/verify';
export const MEMO_DIR = path.join(LOG_DIR, 'memo');
export const SUMMARY_PATH = path.join(LOG_DIR, 'summary.json');
export const VITEST_REPORT = path.join(LOG_DIR, 'vitest.json');
export const CONCURRENCY = 3;
const EXCERPT_LINES = 40;
const MAX_FAILING_TESTS_PRINTED = 20;
const MAX_LOG_BYTES = 64 * 1024 * 1024;
const NAME_WIDTH = 13;
const FAILURE_LINE = /fail|error|warn|problem/i;
const COVERAGE_REPORT = 'coverage/lcov.info';

/** Static gates: no test run, so they finish in seconds and run before the tests. */
export const STATIC_GATES = [
  { name: 'lint', script: 'lint' },
  { name: 'format', script: 'format:check' },
  { name: 'typecheck', script: 'typecheck' },
  { name: 'knip', script: 'knip' },
  { name: 'knip:prod', script: 'knip:prod' },
  { name: 'depcruise', script: 'depcruise' },
  { name: 'guards', script: 'guards', extra: (base) => [`--base=${base}`], usesBase: true },
];

/** Writes the JSON report the summary reads, and keeps the coverage report diff-coverage reads. */
export const TEST_GATE = {
  name: 'test',
  script: 'test:coverage',
  extra: () => ['--reporter=default', '--reporter=json', `--outputFile.json=${VITEST_REPORT}`],
  artifact: COVERAGE_REPORT,
};

/** Runs after `test` because it reads the coverage report that gate writes. */
export const COVERAGE_GATE = {
  name: 'diff-coverage',
  script: 'diff-coverage',
  extra: (base) => [`--compare-branch=${base}`],
  usesBase: true,
};

/** Every gate of `verify`, static gates first. */
export const GATES = [...STATIC_GATES, TEST_GATE];

/** The gates of `check:fast`, the fast pre-push loop: every static gate, including guards, so
 * minigame registry drift and other scope violations are caught before every push. */
export const FAST_GATES = STATIC_GATES;

/** Gate names in the documentation-only minimum suite (CLAUDE.md § Docs-Only Changes). */
export const DOCS_ONLY_GATES = ['format', 'guards'];

export function baseFromArgs(argv) {
  const flag = argv.find((arg) => arg.startsWith('--base='));
  return flag ? flag.slice('--base='.length) : DEFAULT_BASE;
}

export function fullFromArgs(argv) {
  return argv.includes('--full');
}

/**
 * True when at least one file changed and every changed file is documentation
 * under the shared CI classifier. An empty list is not docs-only: nothing was
 * verified yet, so the full suite runs.
 */
export function isDocsOnly(files) {
  return files.length > 0 && !classify(files).any_code;
}

/**
 * Gates to run. `fast` selects the static set for check:fast. Otherwise a documentation-only change
 * gets the minimum, and `full` forces every gate.
 */
export function selectGates(files, { full = false, fast = false } = {}) {
  if (fast) return FAST_GATES;
  if (full || !isDocsOnly(files)) return GATES;
  return GATES.filter((gate) => DOCS_ONLY_GATES.includes(gate.name));
}

/** npm arguments for a gate. The `--` hands the extra options to the script, not to npm. */
export function gateArgs(gate, base) {
  const extra = gate.extra?.(base) ?? [];
  return extra.length > 0 ? ['run', gate.script, '--', ...extra] : ['run', gate.script];
}

function exitCodeOf(error) {
  if (error === null) return 0;
  return typeof error.code === 'number' ? error.code : 1;
}

/**
 * Windows runs bare names such as `npm` (a .cmd shim) through a shell. A shell splits an
 * absolute path that contains spaces, such as process.execPath, so those run directly.
 */
function usesShell(command) {
  return process.platform === 'win32' && !path.isAbsolute(command);
}

/** Runs a command, saves its output to `logPath`, and resolves with its exit code. */
export function runLogged(command, args, logPath, env = {}) {
  return new Promise((resolve) => {
    const options = {
      maxBuffer: MAX_LOG_BYTES,
      shell: usesShell(command),
      env: { ...process.env, ...env },
    };
    execFile(command, args, options, (error, stdout, stderr) => {
      writeFileSync(logPath, `${stdout}${stderr}`);
      resolve(exitCodeOf(error));
    });
  });
}

/**
 * Runs a gate, or reports it cached when it already passed on this tree. Only a pass is memoized,
 * so a failing gate runs again on the next call.
 */
export async function runGate(gate, { base, logDir, env, memo, context }) {
  const started = Date.now();
  const key = memoKey(gate, { ...context, base, env });
  if (memo?.hit(gate, key)) {
    return { name: gate.name, status: 'cached', seconds: 0, logPath: null };
  }
  const logPath = path.join(logDir, `${gate.name}.log`);
  const exitCode = await runLogged('npm', gateArgs(gate, base), logPath, env);
  const seconds = (Date.now() - started) / 1000;
  if (exitCode === 0) memo?.store(gate, key, { gate: gate.name, tree: context.tree, seconds });
  return { name: gate.name, status: exitCode === 0 ? 'pass' : 'fail', seconds, logPath };
}

/** The lines a gate contributes to the summary, rounded to the tenth of a second. */
const roundSeconds = (seconds) => Math.round(seconds * 10) / 10;

export const skipped = (gate, reason) => ({ name: gate.name, status: 'skip', reason });

export function formatLine(result) {
  const label = result.status === 'cached' ? 'PASS' : result.status.toUpperCase();
  const head = `${label}  ${result.name.padEnd(NAME_WIDTH)}`;
  if (result.status === 'skip') return `${head}  ${result.reason}`;
  if (result.status === 'cached') return `${head}  cached: passed on this tree`;
  const time = `${result.seconds.toFixed(1)}s`.padStart(7);
  return result.status === 'fail' ? `${head}${time}  ${result.logPath}` : `${head}${time}`;
}

/** The lines of a log that name a failure, or its last lines when none do. */
export function excerptOf(log, maxLines = EXCERPT_LINES) {
  const lines = log.split('\n').filter((line) => line.trim() !== '');
  const marked = lines.filter((line) => FAILURE_LINE.test(line));
  const picked = marked.length > 0 ? marked.slice(0, maxLines) : lines.slice(-maxLines);
  return picked.join('\n');
}

export function summarize(results, seconds) {
  const count = (status) => results.filter((result) => result.status === status).length;
  const failed = count('fail');
  const verdict = failed === 0 ? 'PASS' : 'FAIL';
  const passed = count('pass') + count('cached');
  const counts = `${passed} passed (${count('cached')} cached), ${failed} failed, ${count('skip')} skipped`;
  return { failed, text: `verify ${verdict}: ${counts} in ${seconds.toFixed(0)}s` };
}

/** The machine-readable record of one run: every gate, and the failing tests of the test gate. */
export function buildSummary({ results, base, branch, tree, seconds, failingTests }) {
  const failed = results.some((result) => result.status === 'fail');
  return {
    verdict: failed ? 'FAIL' : 'PASS',
    base,
    branch: branch ?? null,
    tree: tree ?? null,
    seconds: roundSeconds(seconds),
    gates: results.map((result) => ({
      name: result.name,
      status: result.status,
      seconds: result.seconds === undefined ? null : roundSeconds(result.seconds),
      log: result.logPath ?? null,
      reason: result.reason ?? null,
    })),
    failingTests,
  };
}

/** Runs async tasks with at most `limit` of them in flight at once. */
export async function runPool(tasks, limit) {
  const queue = [...tasks];
  const worker = async () => {
    for (let task = queue.shift(); task; task = queue.shift()) await task();
  };
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, worker));
}

function gitLines(args) {
  return new Promise((resolve, reject) => {
    execFile(GIT_EXECUTABLE, args, { maxBuffer: MAX_LOG_BYTES }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout.split('\n').filter((line) => line !== ''));
    });
  });
}

/** The files this change touches against `base`: committed, uncommitted and new. */
export async function changedFiles(base) {
  const [tracked, untracked] = await Promise.all([
    gitLines(['diff', '--name-only', base]),
    gitLines(['ls-files', '--others', '--exclude-standard']),
  ]);
  return [...tracked, ...untracked];
}

/** The tree hash and branch that key the memo. Empty when git cannot say, which disables the memo. */
async function memoContext() {
  try {
    const [tree, branch] = await Promise.all([
      treeHash(path.join(LOG_DIR, 'index.tmp')),
      currentBranch(),
    ]);
    return { tree, branch };
  } catch {
    return {};
  }
}

/** `RUN_SLOW_TESTS=1` only when the change touches non-test engine code. CI sets it from the same
 * `engine_core` category (.github/workflows/ci.yml).
 */
export function slowTestEnv(files) {
  return { RUN_SLOW_TESTS: classify(files).engine_core ? '1' : '' };
}

function printFailures(results) {
  for (const result of results.filter((item) => item.status === 'fail')) {
    console.log(`\n--- ${result.name} (${result.logPath})`);
    console.log(excerptOf(readFileSync(result.logPath, 'utf8')));
  }
}

function printFailingTests(tests) {
  if (tests.length === 0) return;
  console.log(`\nfailing tests (${tests.length}), full list in ${SUMMARY_PATH}:`);
  for (const test of tests.slice(0, MAX_FAILING_TESTS_PRINTED)) {
    console.log(`  ${test.file} > ${test.name}`);
  }
}

async function main(argv) {
  const base = baseFromArgs(argv);
  const full = fullFromArgs(argv);
  const fast = argv.includes('--fast');
  const started = Date.now();
  mkdirSync(LOG_DIR, { recursive: true });
  let files = [];
  try {
    files = await changedFiles(base);
  } catch {
    console.log(`could not list the changed files against ${base}: running the full suite`);
  }
  const docsOnly = !fast && !full && isDocsOnly(files);
  const context = await memoContext();
  const options = {
    base,
    logDir: LOG_DIR,
    env: files.length ? slowTestEnv(files) : { RUN_SLOW_TESTS: '1' },
    memo: context.tree === undefined ? undefined : createMemo(MEMO_DIR),
    context,
  };
  console.log(`${fast ? 'check:fast' : 'verify'} against ${base}; full logs in ${LOG_DIR}/`);
  if (docsOnly) {
    console.log('documentation-only change: running minimum gates (format, guards)');
  }

  const results = [];
  const record = (result) => {
    results.push(result);
    console.log(formatLine(result));
  };
  const gates = selectGates(files, { full, fast });
  const statics = gates.filter((gate) => gate !== TEST_GATE);
  await runPool(
    statics.map((gate) => async () => record(await runGate(gate, options))),
    CONCURRENCY
  );

  if (gates.includes(TEST_GATE)) {
    rmSync(VITEST_REPORT, { force: true });
    record(await runGate(TEST_GATE, options));
  }
  const testPassed = results.some(
    (result) => result.name === 'test' && (result.status === 'pass' || result.status === 'cached')
  );
  if (!fast && docsOnly) {
    record(skipped(COVERAGE_GATE, 'documentation-only change'));
  } else if (!fast && testPassed) {
    record(await runGate(COVERAGE_GATE, options));
  } else if (!fast) {
    record(skipped(COVERAGE_GATE, 'needs a passing test gate'));
  }

  printFailures(results);
  const failingTests = results.some((result) => result.name === 'test' && result.status === 'fail')
    ? readFailingTests(VITEST_REPORT)
    : [];
  printFailingTests(failingTests);

  const seconds = (Date.now() - started) / 1000;
  const summary = summarize(results, seconds);
  writeFileSync(
    SUMMARY_PATH,
    `${JSON.stringify(buildSummary({ results, base, ...context, seconds, failingTests }), null, 2)}\n`
  );
  console.log(`\n${summary.text}`);
  process.exitCode = summary.failed === 0 ? 0 : 1;
}

// Direct execution only: importing this module in tests does not run the gates.
if (process.argv[1] && /[/\\]verify\.mjs$/.test(process.argv[1])) {
  await main(process.argv.slice(2));
}
