#!/usr/bin/env node
/**
 * `npm run minigames:sync` brings the shared minigame files up to date: it fetches origin/main,
 * rewrites the generated registry blocks, re-records the golden hash, rebuilds the decision log
 * and refreshes the codebase snapshot. Run it after a merge of origin/main, or after a game
 * folder changes.
 *
 * On a merge conflict in one of these files, take the branch's version (`git checkout --ours`),
 * then run this script: it regenerates the file from the folders and from origin/main.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rebuildDecisionLog } from './decisionIds.mjs';
import { formatTs, REGISTRY_FILES, writeRegistry } from './minigameRegistry.mjs';
import { readText, writeKeepingEol } from './guards/shared.mjs';

export const MAIN_REF = 'origin/main';
export const DECISIONS_FILE = 'docs/starbot/DECISIONS.md';
export const GOLDEN_FILE = 'src/lib/minigameGolden.ts';
export const SNAPSHOT_FILE = 'docs/CODEBASE_SNAPSHOT.md';
const VITEST = 'node_modules/vitest/vitest.mjs';
export const PRETTIER_BIN = 'node_modules/prettier/bin/prettier.cjs';

/** Runs a script with the current Node and the repo's own tools, never a PATH lookup. */
export function runNode(script, args, env = {}) {
  const result = spawnSync(process.execPath, [path.resolve(script), ...args], {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) throw new Error(`${path.basename(script)} ${args.join(' ')} failed`);
}

export function fetchMain() {
  const [remote, branch] = MAIN_REF.split('/');
  execFileSync('git', ['fetch', '--quiet', remote, branch], { stdio: 'inherit' });
}

/** The file as origin/main has it. Read after `fetchMain`, never from the local checkout. */
export function mainFile(file) {
  return execFileSync('git', ['show', `${MAIN_REF}:${file}`], { encoding: 'utf8' });
}

export async function syncDecisions({ newRow } = {}) {
  const workingText = readText(DECISIONS_FILE);
  const rebuilt = rebuildDecisionLog({
    mainText: mainFile(DECISIONS_FILE).replace(/\r\n/g, '\n'),
    workingText,
    newRow,
  });
  const formatted = await formatTs(rebuilt, DECISIONS_FILE);
  if (formatted !== workingText) writeKeepingEol(DECISIONS_FILE, formatted);
}

async function refreshSnapshot() {
  runNode('scripts/generate-snapshot.mjs', []);
  const text = readText(SNAPSHOT_FILE);
  writeKeepingEol(SNAPSHOT_FILE, await formatTs(text, SNAPSHOT_FILE));
}

const TOUCHABLE = [...Object.values(REGISTRY_FILES), GOLDEN_FILE, DECISIONS_FILE, SNAPSHOT_FILE];

/**
 * Syncs the shared files. `newGame` is set by the scaffolder: it records the new game's fixture
 * and adds its decision row (`decisionRow(id)`) before the rest of the sync runs.
 * Returns the files whose text changed.
 */
export async function syncMinigames({ newGame } = {}) {
  const before = Object.fromEntries(TOUCHABLE.map((file) => [file, readText(file)]));
  fetchMain();
  await writeRegistry();
  if (newGame) {
    runNode(VITEST, ['run', 'src/minigames/fixtures.record.test.ts'], {
      RECORD_FIXTURE: newGame.id,
    });
  }
  runNode(VITEST, ['run', 'src/lib/minigameGolden.test.ts'], { UPDATE_GOLDEN: '1' });
  await syncDecisions({ newRow: newGame?.decisionRow });
  await refreshSnapshot();
  return TOUCHABLE.filter((file) => readText(file) !== before[file]);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const changed = await syncMinigames();
    process.stdout.write(
      changed.length > 0
        ? `minigames:sync changed:\n  ${changed.join('\n  ')}\n`
        : 'minigames:sync: nothing to change\n'
    );
  } catch (error) {
    process.stderr.write(`minigames:sync failed: ${error.message}\n`);
    process.exit(1);
  }
}
