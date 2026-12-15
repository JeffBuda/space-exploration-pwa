#!/usr/bin/env node
/**
 * `npm run minigames:sync` brings the shared minigame files up to date: it fetches origin/main,
 * rewrites the generated registry blocks, and records each game's golden hash in its slice.
 * Run it after a merge of origin/main, or after a game folder changes.
 *
 * On a merge conflict in one of these files, take the branch's version (`git checkout --ours`),
 * then run this script: it regenerates the file from the folders and from origin/main.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverGames, REGISTRY_FILES, writeRegistry } from './minigameRegistry.mjs';
import { GIT_EXECUTABLE, readText } from './guards/shared.mjs';

export const MAIN_REF = 'origin/main';
export const sliceGoldenOf = (slug) => `src/minigames/${slug}/golden.ts`;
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
  execFileSync(GIT_EXECUTABLE, ['fetch', '--quiet', remote, branch], { stdio: 'inherit' }); // NOSONAR: absolute-path GIT_EXECUTABLE from guards/shared.mjs
}

/** Every file this sync may change, as it stands now. */
function touchableFiles(games) {
  return [...Object.values(REGISTRY_FILES), ...games.map((game) => sliceGoldenOf(game.slug))];
}

/**
 * Syncs the shared files. `newGame` is set by the scaffolder, which has already written the slice:
 * the fixture is recorded for it. Returns the files whose text changed.
 */
export async function syncMinigames({ newGame } = {}) {
  const games = discoverGames();
  const files = touchableFiles(games);
  const before = Object.fromEntries(files.map((file) => [file, readText(file)]));
  fetchMain();
  await writeRegistry();
  if (newGame) {
    runNode(VITEST, ['run', 'src/minigames/fixtures.record.test.ts'], {
      RECORD_FIXTURE: newGame.id,
    });
  }
  runNode(VITEST, ['run', 'src/lib/minigameGolden.test.ts'], { UPDATE_GOLDEN: '1' });
  const after = await Promise.all(
    files.map(async (file) => [file, existsSync(file) ? readText(file) : null])
  );
  return after.filter(([file, text]) => before[file] !== text).map(([file]) => file);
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
