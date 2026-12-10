#!/usr/bin/env node
/**
 * `npm run minigames:sync` brings the shared minigame files up to date: it fetches origin/main,
 * rewrites the generated registry blocks, records each game's golden hash in its slice, rebuilds
 * the decision logs (the shared DECISIONS.md and each game's ledger) and refreshes the snapshot.
 * Run it after a merge of origin/main, or after a game folder changes.
 *
 * On a merge conflict in one of these files, take the branch's version (`git checkout --ours`),
 * then run this script: it regenerates the file from the folders and from origin/main.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ledgerPrefix, rebuildDecisionLog, SHARED_PREFIX } from './decisionIds.mjs';
import { discoverGames, formatTs, REGISTRY_FILES, writeRegistry } from './minigameRegistry.mjs';
import { readText, writeKeepingEol } from './guards/shared.mjs';

export const MAIN_REF = 'origin/main';
export const DECISIONS_FILE = 'docs/starbot/DECISIONS.md';
export const LEDGER_DIR = 'docs/starbot/decisions/minigames';
export const SNAPSHOT_FILE = 'docs/CODEBASE_SNAPSHOT.md';
export const sliceGoldenOf = (slug) => `src/minigames/${slug}/golden.ts`;
export const ledgerOf = (slug) => `${LEDGER_DIR}/${slug}.md`;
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

/** The file as origin/main has it, or null when main does not have it yet. */
export function mainFileOrNull(file) {
  try {
    return execFileSync('git', ['show', `${MAIN_REF}:${file}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

/** Rebuilds one decision log from origin/main plus this branch's rows, and formats it. */
export async function syncLog(file, { prefix, newRow } = {}) {
  const workingText = readText(file);
  const mainText = mainFileOrNull(file);
  const next =
    mainText === null
      ? workingText
      : rebuildDecisionLog({
          mainText: mainText.replace(/\r\n/g, '\n'),
          workingText,
          newRow,
          prefix,
        });
  const formatted = await formatTs(next, file);
  if (formatted !== workingText) writeKeepingEol(file, formatted);
}

async function refreshSnapshot() {
  runNode('scripts/generate-snapshot.mjs', []);
  const text = readText(SNAPSHOT_FILE);
  writeKeepingEol(SNAPSHOT_FILE, await formatTs(text, SNAPSHOT_FILE));
}

/** Every file this sync may change, as it stands now. */
function touchableFiles(games) {
  return [
    ...Object.values(REGISTRY_FILES),
    ...games.map((game) => sliceGoldenOf(game.slug)),
    DECISIONS_FILE,
    ...games.map((game) => ledgerOf(game.slug)).filter((file) => existsSync(file)),
    SNAPSHOT_FILE,
  ];
}

/**
 * Syncs the shared files. `newGame` is set by the scaffolder, which has already written the slice
 * and its ledger: the fixture is recorded for it. Returns the files whose text changed.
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
  await syncLog(DECISIONS_FILE, { prefix: SHARED_PREFIX });
  for (const game of games) {
    if (existsSync(ledgerOf(game.slug))) {
      await syncLog(ledgerOf(game.slug), { prefix: ledgerPrefix(game.slug) });
    }
  }
  await refreshSnapshot();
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
