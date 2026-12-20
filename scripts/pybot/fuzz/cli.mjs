#!/usr/bin/env node
// `npm run pybot:fuzz:diff -- --count 5000 --seed 7` (S2-7, TESTING.md "Differential fuzzer").
//
// Generates random PyBot programs, runs each under CPython 3.12 and under PyBot, and writes every difference, minimised,
// into the run corpus as a failing case. It exits non-zero when there is any difference. It needs python3 (3.12), so it is
// a local and weekly tool; CI replays the committed corpus only.
//
//   --count N     programs to generate (default 1000)
//   --seed N      generator seed (default 7)
//   --sample N    also commit the first N matching programs as corpus cases (the CI sample)
//   --shapes S    `general` (default) or `aliasing`: programs that share, pass, store, change and return lists and dicts
//                 (S2-8, L4). A program Check refuses for the aliasing rule is not a failure; one it accepts must match.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { caseNameFor, sampleCaseName, writeCorpusCase } from './corpus.mjs';
import { generateAliasingProgram } from './aliasing.mjs';
import { runCPythonBatch } from './cpython.mjs';
import { runDifferential } from './driver.mjs';
import { generateProgram } from './generator.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CORPUS_DIR = join(ROOT, 'tests', 'pybot', 'corpus', 'run');
const GOLDEN_SCRIPT = join(ROOT, 'scripts', 'pybot', 'golden.mjs');
const TARGET = '/tests/pybot/support/fuzzTarget.ts';

function numberFlag(argv, flag, fallback) {
  const at = argv.indexOf(flag);
  if (at < 0) return fallback;
  const value = Number(argv[at + 1]);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`pybot:fuzz:diff: ${flag} needs a whole number, got ${String(argv[at + 1])}`);
  }
  return value;
}

const GENERATORS = { general: generateProgram, aliasing: generateAliasingProgram };

function shapesFlag(argv) {
  const at = argv.indexOf('--shapes');
  const name = at < 0 ? 'general' : String(argv[at + 1]);
  if (!(name in GENERATORS)) {
    throw new Error(`pybot:fuzz:diff: --shapes needs general or aliasing, got ${name}`);
  }
  return name;
}

function parseOptions(argv) {
  return {
    count: numberFlag(argv, '--count', 1000),
    seed: numberFlag(argv, '--seed', 7),
    sample: numberFlag(argv, '--sample', 0),
    shapes: shapesFlag(argv),
  };
}

function printFailure(failure) {
  console.log(`  #${failure.index} ${failure.kind}: ${failure.reason}`);
}

/** Writes each minimised failure and each sample program into the corpus, then regenerates the golden. */
function commitCases(report, options) {
  const failureWrites = report.failures.map((failure) =>
    writeCorpusCase({
      corpusDir: CORPUS_DIR,
      name: caseNameFor(failure.minimised),
      source: failure.minimised,
    })
  );
  const sampleWrites = report.matched.map((item) =>
    writeCorpusCase({
      corpusDir: CORPUS_DIR,
      name: sampleCaseName(options.seed, item.index, options.shapes),
      source: item.source,
    })
  );
  const written = [...failureWrites, ...sampleWrites].filter((write) => write.written);
  written.forEach((write) => console.log(`  wrote ${write.path}`));
  if (written.length === 0) return 0;
  const golden = spawnSync(process.execPath, [GOLDEN_SCRIPT], { stdio: 'inherit' });
  return golden.status ?? 1;
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const vite = await createServer({
    configFile: false,
    root: ROOT,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const target = await vite.ssrLoadModule(TARGET);
    const report = runDifferential({
      count: options.count,
      seed: options.seed,
      keepMatches: options.sample,
      generate: GENERATORS[options.shapes],
      runCPython: runCPythonBatch,
      runPyBot: target.runPyBot,
    });
    const { tally } = report;
    console.log(
      `pybot:fuzz:diff: seed ${report.seed}, ${report.count} programs: ` +
        Object.entries(tally)
          .map(([kind, count]) => `${kind} ${count}`)
          .join(', ')
    );
    report.failures.forEach(printFailure);
    const goldenStatus = commitCases(report, options);
    if (report.failures.length > 0) return 1;
    return goldenStatus;
  } finally {
    await vite.close();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  }
);
