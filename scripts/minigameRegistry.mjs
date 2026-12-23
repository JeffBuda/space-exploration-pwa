/**
 * The generated lines of the minigame registry. A game is a folder `src/minigames/<slug>/`
 * with a `def.ts`. This module reads those folders and writes three shared blocks, sorted by
 * ID with one member per line, so a game PR adds only lines that name that game.
 *
 * A block sits between `// BEGIN GENERATED: <NAME>` and `// END GENERATED: <NAME>`. Never edit
 * a block by hand: `npm run minigames:sync` rewrites it, and `--check` fails while it is stale.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { format, resolveConfig } from 'prettier';
import { readText, writeKeepingEol } from './guards/shared.mjs';

export const GAMES_DIR = 'src/minigames';

export const REGISTRY_FILES = {
  kinds: 'src/engine/minigames/minigame.types.ts',
  index: 'src/minigames/index.ts',
  ui: 'src/minigames/ui.index.ts',
};

const BINDING_EXPORT = /^export const (\w+_BINDING)\b/m;
const UI_EXPORT = /^export const (\w+_UI)\b/m;
const GOLDEN_EXPORT = /^export const (\w+_GOLDEN_HASH)\b/m;
const SOURCE_FILE = /\.tsx?$/;
const TEST_FILE = /\.test\.tsx?$/;

export const idOfSlug = (slug) => slug.replaceAll('-', '_').toUpperCase();

const byId = (a, b) => (a.id < b.id ? -1 : Number(a.id > b.id));

/**
 * One game from the source of its folder: `defSource` is `def.ts`, `goldenSource` is `golden.ts`,
 * `uiFiles` are the `ui/` files as `{ name, source }` (name without extension). The binding, the
 * UI and the golden hash are found by their export names, so a file name such as `landerUi` needs
 * no special case.
 */
export function gameFromSources({ slug, defSource, goldenSource, uiFiles }) {
  const id = idOfSlug(slug);
  if (!defSource.includes(`kind: '${id}'`)) {
    throw new Error(`${slug}/def.ts must declare kind: '${id}'`);
  }
  const binding = BINDING_EXPORT.exec(defSource)?.[1];
  if (binding === undefined) throw new Error(`${slug}/def.ts exports no *_BINDING`);
  const golden = GOLDEN_EXPORT.exec(goldenSource)?.[1];
  if (golden === undefined) throw new Error(`${slug}/golden.ts exports no *_GOLDEN_HASH`);
  const ui = uiFiles
    .map((file) => ({ module: file.name, exportName: UI_EXPORT.exec(file.source)?.[1] }))
    .find((candidate) => candidate.exportName !== undefined);
  if (ui === undefined) throw new Error(`${slug}/ui exports no *_UI`);
  return { id, slug, binding, golden, uiModule: ui.module, uiExport: ui.exportName };
}

function uiFilesOf(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => SOURCE_FILE.test(name) && !TEST_FILE.test(name))
    .sort()
    .map((name) => ({
      name: name.replace(SOURCE_FILE, ''),
      source: readText(path.join(dir, name)),
    }));
}

/** Every game folder under `root`, sorted by ID. A folder without a `def.ts` is not a game. */
export function discoverGames(root = '.') {
  const dir = path.join(root, GAMES_DIR);
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(dir, entry.name, 'def.ts')))
    .map((entry) =>
      gameFromSources({
        slug: entry.name,
        defSource: readText(path.join(dir, entry.name, 'def.ts')),
        goldenSource: readText(path.join(dir, entry.name, 'golden.ts')),
        uiFiles: uiFilesOf(path.join(dir, entry.name, 'ui')),
      })
    )
    .sort(byId);
}

function requireGames(games) {
  if (games.length === 0) throw new Error(`no minigame folder under ${GAMES_DIR}/`);
  return games;
}

export function renderKinds(games) {
  const members = requireGames(games).map((game) => `  '${game.id}',`);
  return [
    'export const MINIGAME_KINDS = [',
    ...members,
    '] as const;',
    'export type MinigameKind = (typeof MINIGAME_KINDS)[number];',
  ].join('\n');
}

export function renderImports(games) {
  return requireGames(games)
    .flatMap((game) => [
      `import { ${game.binding} } from '@/minigames/${game.slug}/def';`,
      `import { ${game.golden} } from '@/minigames/${game.slug}/golden';`,
    ])
    .join('\n');
}

export function renderDefs(games) {
  return requireGames(games)
    .map((game) => `  ${game.id}: ${game.binding},`)
    .join('\n');
}

export function renderGoldens(games) {
  return requireGames(games)
    .map((game) => `  ${game.id}: ${game.golden},`)
    .join('\n');
}

export function renderUis(games) {
  return requireGames(games)
    .map(
      (game) =>
        `  ${game.id}: lazyMinigameUi(() =>\n` +
        `    import('@/minigames/${game.slug}/ui/${game.uiModule}').then((module) => module.${game.uiExport})\n` +
        '  ),'
    )
    .join('\n');
}

/** Replaces the body of the generated block `name`; throws when the markers are missing. */
export function spliceBlock(source, name, body) {
  const begin = `// BEGIN GENERATED: ${name}\n`;
  const end = `// END GENERATED: ${name}`;
  const start = source.indexOf(begin);
  const stop = source.indexOf(end);
  if (start < 0 || stop < start) throw new Error(`cannot find the generated block ${name}`);
  return `${source.slice(0, start + begin.length)}${body}\n${source.slice(stop)}`;
}

/** The three files with their generated blocks rewritten, before formatting. */
export function generateRegistry(sources, games) {
  const index = spliceBlock(
    spliceBlock(
      spliceBlock(sources[REGISTRY_FILES.index], 'MINIGAME_IMPORTS', renderImports(games)),
      'MINIGAME_DEFS',
      renderDefs(games)
    ),
    'MINIGAME_GOLDENS',
    renderGoldens(games)
  );
  return {
    [REGISTRY_FILES.kinds]: spliceBlock(
      sources[REGISTRY_FILES.kinds],
      'MINIGAME_KINDS',
      renderKinds(games)
    ),
    [REGISTRY_FILES.index]: index,
    [REGISTRY_FILES.ui]: spliceBlock(sources[REGISTRY_FILES.ui], 'MINIGAME_UIS', renderUis(games)),
  };
}

export async function formatTs(text, file) {
  const config = await resolveConfig(file);
  return format(text, { ...config, filepath: file });
}

function readSources(root) {
  return Object.fromEntries(
    Object.values(REGISTRY_FILES).map((file) => [file, readText(path.join(root, file))])
  );
}

async function expectedRegistry(root) {
  const sources = readSources(root);
  const generated = generateRegistry(sources, discoverGames(root));
  const expected = {};
  for (const [file, text] of Object.entries(generated)) {
    expected[file] = await formatTs(text, file);
  }
  return { sources, expected };
}

/** Problems found in the generated blocks; an empty list means the registry is current. */
export async function registryProblems(root = '.') {
  const { sources, expected } = await expectedRegistry(root);
  return Object.keys(expected)
    .filter((file) => expected[file] !== sources[file])
    .map((file) => `${file} is stale: run npm run minigames:sync`);
}

/** Rewrites the stale blocks and returns the files that changed. */
export async function writeRegistry(root = '.') {
  const { sources, expected } = await expectedRegistry(root);
  return Object.keys(expected).filter((file) => {
    if (expected[file] === sources[file]) return false;
    writeKeepingEol(path.join(root, file), expected[file]);
    return true;
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename;

if (isMain) {
  const problems = await registryProblems();
  if (problems.length > 0) {
    process.stdout.write(`${problems.join('\n')}\n`);
    process.exit(1);
  }
  process.stdout.write('minigame registry is current\n');
}
