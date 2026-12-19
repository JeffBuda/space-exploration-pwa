// Regenerates the CPython run golden, or with --check verifies it without Python (S1-4, PB-148).
// Run through `npm run pybot:golden` (regenerates with CPython 3.12) and `npm run pybot:golden -- --check`.
import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync } from 'node:fs';
import {
  GENERATOR_PATH,
  GOLDEN_PATH,
  MANIFEST_PATH,
  readCorpus,
  readJson,
} from './goldenFiles.mjs';
import { goldenProblems, manifestProblems } from './goldenRules.mjs';

function check() {
  const cases = readCorpus();
  const problems = [
    ...manifestProblems(cases, readJson(MANIFEST_PATH)),
    ...goldenProblems(readJson(GOLDEN_PATH), cases),
  ];
  if (problems.length === 0) {
    console.log(`pybot:golden: ${cases.length} cases match the committed CPython 3.12 golden.`);
    return 0;
  }
  for (const problem of problems) console.error(`pybot:golden: ${problem}`);
  console.error(
    'pybot:golden: fix the corpus, or run `npm run pybot:golden` and commit the result.'
  );
  return 1;
}

// The child's PATH is fixed: only these system directories, and only ones the current user cannot write to.
const SYSTEM_BIN_DIRS = ['/usr/local/bin', '/usr/bin', '/bin'];

function isUnwritable(dir) {
  try {
    accessSync(dir, constants.W_OK);
    return false;
  } catch {
    return true;
  }
}

function fixedPath() {
  return SYSTEM_BIN_DIRS.filter((dir) => existsSync(dir) && isUnwritable(dir)).join(':');
}

function regenerate() {
  const PATH = fixedPath();
  const result = spawnSync('python3', [GENERATOR_PATH], { stdio: 'inherit', env: { PATH } });
  if (result.error) {
    console.error(
      `pybot:golden: could not run python3 from ${PATH || 'no fixed directory'}: ${result.error.message}`
    );
    return 1;
  }
  return result.status ?? 1;
}

process.exitCode = process.argv.includes('--check') ? check() : regenerate();
