#!/usr/bin/env node
// Runs the CLAUDE.md Pre-Completion Checklist in one pass with short output.
//
//   npm run verify                      compare against origin/main
//   npm run verify -- --base=<branch>   stacked PR: compare against its base branch
//   npm run verify -- --full            run every gate even for a docs-only change
//
// A documentation-only change (the classifier in scripts/classify-changes.mjs
// reports no code category: Markdown, docs/ and agent-skill files only) runs
// just the minimum gates — format check and guards. Any doubt (empty diff,
// unknown base) runs the full suite.
// Every gate runs even when another one fails, so one run reports every failure.
// The console prints one line per gate and the failing lines of each failed gate;
// the full output of each gate is kept in artifacts/verify/<gate>.log.

import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { classify } from './classify-changes.mjs';
import { GIT_EXECUTABLE } from './guards/shared.mjs';

export const DEFAULT_BASE = 'origin/main';
export const LOG_DIR = 'artifacts/verify';
export const CONCURRENCY = 3;
const EXCERPT_LINES = 40;
const MAX_LOG_BYTES = 64 * 1024 * 1024;
const NAME_WIDTH = 13;
const FAILURE_LINE = /fail|error|warn|problem/i;

/** Gates that run concurrently. `test` comes first because it is the slowest. */
export const GATES = [
  { name: 'test', script: 'test:coverage' },
  { name: 'lint', script: 'lint' },
  { name: 'format', script: 'format:check' },
  { name: 'typecheck', script: 'typecheck' },
  { name: 'knip', script: 'knip' },
  { name: 'knip:prod', script: 'knip:prod' },
  { name: 'depcruise', script: 'depcruise' },
  { name: 'guards', script: 'guards', extra: (base) => [`--base=${base}`] },
];

/** Runs after `test` because it reads the coverage/lcov.info that gate writes. */
export const COVERAGE_GATE = {
  name: 'diff-coverage',
  script: 'diff-coverage',
  extra: (base) => [`--compare-branch=${base}`],
};

export function baseFromArgs(argv) {
  const flag = argv.find((arg) => arg.startsWith('--base='));
  return flag ? flag.slice('--base='.length) : DEFAULT_BASE;
}

export function fullFromArgs(argv) {
  return argv.includes('--full');
}

/** Gate names in the documentation-only minimum suite (CLAUDE.md § Docs-Only Changes). */
export const DOCS_ONLY_GATES = ['format', 'guards'];

/**
 * True when at least one file changed and every changed file is documentation
 * under the shared CI classifier. An empty list is not docs-only: nothing was
 * verified yet, so the full suite runs.
 */
export function isDocsOnly(files) {
  return files.length > 0 && !classify(files).any_code;
}

/** Gates to run: the minimum for a documentation-only change unless `--full` forces every gate. */
export function selectGates(files, { full = false } = {}) {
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

export async function runGate(gate, { base, logDir, env }) {
  const started = Date.now();
  const logPath = path.join(logDir, `${gate.name}.log`);
  const exitCode = await runLogged('npm', gateArgs(gate, base), logPath, env);
  return {
    name: gate.name,
    status: exitCode === 0 ? 'pass' : 'fail',
    seconds: (Date.now() - started) / 1000,
    logPath,
  };
}

/**
 * `RUN_SLOW_TESTS=1` only when the change touches non-test engine code. CI sets it from the same
 * `engine_core` category (.github/workflows/ci.yml).
 */
export function slowTestEnv(files) {
  return { RUN_SLOW_TESTS: classify(files).engine_core ? '1' : '' };
}

function gitLines(args) {
  return new Promise((resolve, reject) => {
    execFile(
      GIT_EXECUTABLE, // NOSONAR: absolute-path executable from guards/shared.mjs, never PATH-resolved
      args,
      { maxBuffer: MAX_LOG_BYTES },
      (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout.split('\n').filter((line) => line !== ''));
      }
    );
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

export const skipped = (gate, reason) => ({ name: gate.name, status: 'skip', reason });

export function formatLine(result) {
  const head = `${result.status.toUpperCase()}  ${result.name.padEnd(NAME_WIDTH)}`;
  if (result.status === 'skip') return `${head}  ${result.reason}`;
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
  const counts = `${count('pass')} passed, ${failed} failed, ${count('skip')} skipped`;
  return { failed, text: `verify ${verdict}: ${counts} in ${seconds.toFixed(0)}s` };
}

/** Runs async tasks with at most `limit` of them in flight at once. */
export async function runPool(tasks, limit) {
  const queue = [...tasks];
  const worker = async () => {
    for (let task = queue.shift(); task; task = queue.shift()) await task();
  };
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, worker));
}

async function main(argv) {
  const base = baseFromArgs(argv);
  const full = fullFromArgs(argv);
  const started = Date.now();
  let files = [];
  try {
    files = await changedFiles(base);
  } catch {
    console.log(`could not list the changed files against ${base}: running the full suite`);
  }
  const docsOnly = !full && isDocsOnly(files);
  const options = {
    base,
    logDir: LOG_DIR,
    env: files.length ? slowTestEnv(files) : { RUN_SLOW_TESTS: '1' },
  };
  mkdirSync(LOG_DIR, { recursive: true });
  console.log(`verify against ${base}; full logs in ${LOG_DIR}/`);
  if (docsOnly) {
    console.log('documentation-only change: running minimum gates (format, guards)');
  }

  const results = [];
  const record = (result) => {
    results.push(result);
    console.log(formatLine(result));
  };
  await runPool(
    selectGates(files, { full }).map((gate) => async () => record(await runGate(gate, options))),
    CONCURRENCY
  );

  const testPassed = results.some((result) => result.name === 'test' && result.status === 'pass');
  if (docsOnly) {
    record(skipped(COVERAGE_GATE, 'documentation-only change'));
  } else if (testPassed) {
    record(await runGate(COVERAGE_GATE, options));
  } else {
    record(skipped(COVERAGE_GATE, 'needs a passing test gate'));
  }

  for (const result of results.filter((item) => item.status === 'fail')) {
    console.log(`\n--- ${result.name} (${result.logPath})`);
    console.log(excerptOf(readFileSync(result.logPath, 'utf8')));
  }
  const summary = summarize(results, (Date.now() - started) / 1000);
  console.log(`\n${summary.text}`);
  process.exitCode = summary.failed === 0 ? 0 : 1;
}

// Direct execution only: importing this module in tests does not run the gates.
if (process.argv[1] && /[/\\]verify\.mjs$/.test(process.argv[1])) {
  await main(process.argv.slice(2));
}
