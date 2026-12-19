// Regenerates the CPython goldens and records the generation (`npm run pybot:golden`), or with --check
// fails when the golden inputs changed since the last generation (`npm run pybot:golden -- --check`). PB-148.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import prettier from 'prettier';
import {
  appendGeneration,
  currentRecord,
  GOLDEN_DIR,
  GOLDEN_FILES,
  MANIFEST_PATH,
  readGenerations,
  ROOT,
  staleReasons,
} from './goldenManifest.mjs';

const PYTHON = process.env.PYBOT_PYTHON ?? 'python';

async function formatted(relativePath, text) {
  const absolute = join(ROOT, relativePath);
  const config = (await prettier.resolveConfig(absolute)) ?? {};
  return prettier.format(text, { ...config, filepath: absolute });
}

async function formatInPlace(relativePath) {
  const text = readFileSync(join(ROOT, relativePath), 'utf8');
  writeFileSync(join(ROOT, relativePath), await formatted(relativePath, text));
}

async function generate() {
  execFileSync(PYTHON, ['scripts/pybot/golden.py'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  for (const file of GOLDEN_FILES) {
    await formatInPlace(`${GOLDEN_DIR}/${file}`);
  }
  const generations = readGenerations();
  const next = appendGeneration(generations, currentRecord());
  if (next === generations) {
    console.log('pybot:golden: the goldens match the last generation; nothing appended.');
    return;
  }
  const manifest = JSON.stringify({ generations: next }, null, 2) + '\n';
  writeFileSync(join(ROOT, MANIFEST_PATH), await formatted(MANIFEST_PATH, manifest));
  console.log(`pybot:golden: recorded generation ${next.length} in ${MANIFEST_PATH}.`);
}

function check() {
  const reasons = staleReasons(readGenerations(), currentRecord());
  if (reasons.length === 0) {
    console.log('pybot:golden: the goldens match the manifest.');
    return;
  }
  for (const reason of reasons) {
    console.error(`pybot:golden: ${reason}`);
  }
  process.exitCode = 1;
}

if (process.argv.includes('--check')) {
  check();
} else {
  await generate();
}
