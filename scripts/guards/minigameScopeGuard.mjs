import { git, report } from './shared.mjs';

const SLICES_DIR = 'src/minigames/';
const SHELL_FOLDERS = new Set(['kit', 'host']);
const STORIES_DIR = 'src/stories/03-Minigames/';

const KIND_UNION_FILE = 'src/engine/minigames/minigame.types.ts';
const LIST_FILES = ['src/minigames/index.ts', 'src/minigames/ui.index.ts'];
const GOLDEN_FILE = 'src/lib/minigameGolden.ts';
const DECISIONS_FILE = 'docs/starbot/DECISIONS.md';
const SNAPSHOT_FILE = 'docs/CODEBASE_SNAPSHOT.md';

const GAME_BRANCH = /^game\/([a-z0-9]+(?:-[a-z0-9]+)+)$/;
const EXEMPT_BRANCH = /^(w\d+|shell)\//;

const capitalize = (word) => word[0].toUpperCase() + word.slice(1);

/** Every spelling of a game's name that the registration lines and the story file use. */
export function namesOfSlug(slug) {
  const words = slug.split('-');
  const pascal = words.map(capitalize).join('');
  return {
    slug,
    id: words.join('_').toUpperCase(),
    pascal,
    camel: pascal[0].toLowerCase() + pascal.slice(1),
  };
}

/** The game folder a changed file belongs to, or null for the shell (kit, host, the lists, tests). */
export function sliceOf(file) {
  if (!file.startsWith(SLICES_DIR)) return null;
  const [name, rest] = file.slice(SLICES_DIR.length).split('/');
  return rest === undefined || SHELL_FOLDERS.has(name) ? null : name;
}

export function parseNameStatus(text) {
  return text
    .split('\n')
    .filter(Boolean)
    .map((row) => {
      const [code, ...files] = row.split('\t');
      return { status: code[0], file: files[files.length - 1] };
    });
}

/** The removed and added lines of a zero-context diff, without the file headers. */
export function parseDiff(text) {
  const lines = text.split('\n');
  const body = lines.filter((line) => !/^(\+\+\+|---)/.test(line));
  return {
    removed: body.filter((line) => line.startsWith('-')).map((line) => line.slice(1)),
    added: body.filter((line) => line.startsWith('+')).map((line) => line.slice(1)),
  };
}

const quotedIds = (lines) => lines.join(' ').match(/'[A-Z0-9_]+'/g) ?? [];

function unionProblems(diff, names) {
  const strip = (line) => line.replace(/export type MinigameKind =|'[A-Z0-9_]+'|[|;\s]/g, '');
  const before = quotedIds(diff.removed);
  const after = quotedIds(diff.added);
  const clean = [...diff.removed, ...diff.added].every((line) => strip(line) === '');
  const adds = after.length === before.length + 1 && after.includes(`'${names.id}'`);
  const keeps = before.every((kind) => after.includes(kind));
  return clean && adds && keeps ? [] : [`${KIND_UNION_FILE} may only gain '${names.id}'`];
}

const PUNCTUATION_ONLY = /^[\s)\]},;]*$/;

function listProblems(file, diff, names) {
  const mine = [names.id, names.slug, names.pascal, names.camel];
  const stray = diff.added.filter(
    (line) => !PUNCTUATION_ONLY.test(line) && !mine.some((name) => line.includes(name))
  );
  if (diff.removed.length === 0 && stray.length === 0) return [];
  return [`${file} may only gain lines that register ${names.id}`];
}

const HASH_LINE = /^export const MINIGAME_GOLDEN_HASH = '[0-9a-f]+';$/;

function goldenProblems(diff) {
  const ok = [diff.removed, diff.added].every(
    (lines) => lines.length === 1 && HASH_LINE.test(lines[0])
  );
  return ok ? [] : [`${GOLDEN_FILE} may only change the MINIGAME_GOLDEN_HASH line`];
}

function decisionProblems(diff) {
  const ok = diff.removed.length === 0 && diff.added.every((line) => /^\| D-\d+ \|/.test(line));
  return ok ? [] : [`${DECISIONS_FILE} may only gain decision rows`];
}

const TRIGGERS_MESSAGE = 'a game PR must leave triggers empty; wiring a trigger is an owner change';

function triggerProblems(change, diffOf, headFileOf) {
  if (change.status === 'A') {
    return /\btriggers:\s*\[\s*\]/.test(headFileOf(change.file))
      ? []
      : [`${change.file}: ${TRIGGERS_MESSAGE}`];
  }
  const { removed, added } = diffOf(change.file);
  const touched = [...removed, ...added].some((line) => /\btriggers\b/.test(line));
  return touched ? [`${change.file}: ${TRIGGERS_MESSAGE}`] : [];
}

function registrationProblems(change, names, diffOf) {
  const { file } = change;
  if (file === SNAPSHOT_FILE) return [];
  const diff = diffOf(file);
  if (file === KIND_UNION_FILE) return unionProblems(diff, names);
  if (LIST_FILES.includes(file)) return listProblems(file, diff, names);
  if (file === GOLDEN_FILE) return goldenProblems(diff);
  if (file === DECISIONS_FILE) return decisionProblems(diff);
  return null;
}

function fileProblems(change, names, { diffOf, headFileOf }) {
  const { file } = change;
  if (file === `${SLICES_DIR}${names.slug}/def.ts`) {
    return triggerProblems(change, diffOf, headFileOf);
  }
  if (file.startsWith(`${SLICES_DIR}${names.slug}/`)) return [];
  if (file.startsWith(`${STORIES_DIR}${names.pascal}.`)) return [];
  const registration = registrationProblems(change, names, diffOf);
  if (registration !== null) return registration;
  return [`${file} is outside the scope of ${names.slug}`];
}

/** Which game a PR is about, or why it cannot be judged; `null` means the guard does not apply. */
export function targetOf(branch, slugs) {
  if (EXEMPT_BRANCH.test(branch)) return null;
  const named = GAME_BRANCH.exec(branch)?.[1];
  if (named !== undefined) return { slug: named };
  if (slugs.length === 0) return null;
  if (slugs.length > 1)
    return { error: `one game per PR, but this PR changes ${slugs.join(', ')}` };
  return { slug: slugs[0] };
}

/**
 * `changes` are `{ status, file }` rows of the PR; `diffOf(file)` and `headFileOf(file)` read the
 * PR's diff and the file as the PR leaves it.
 */
export function scopeProblems({ branch, changes, diffOf, headFileOf }) {
  const slugs = [...new Set(changes.map(({ file }) => sliceOf(file)).filter(Boolean))];
  const target = targetOf(branch, slugs);
  if (target === null) return [];
  if (target.error !== undefined) return [target.error];
  const names = namesOfSlug(target.slug);
  const problems = changes.flatMap((change) => fileProblems(change, names, { diffOf, headFileOf }));
  if (problems.length === 0) return [];
  const hint = `A game PR may change only src/minigames/${names.slug}/, its story and its registration lines. Stop and report what you need instead of editing the rest.`;
  return [...problems, hint];
}

export function runMinigameScopeGuard({ branch, base }) {
  const range = `${base}...HEAD`;
  const changes = parseNameStatus(git(['diff', '--name-status', '--no-renames', range]));
  return scopeProblems({
    branch,
    changes,
    diffOf: (file) => parseDiff(git(['diff', '-U0', '--no-renames', range, '--', file])),
    headFileOf: (file) => git(['show', `HEAD:${file}`]),
  });
}

const option = (name, fallback) =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;

if (process.argv[1]?.endsWith('minigameScopeGuard.mjs')) {
  const branch = option('branch', git(['rev-parse', '--abbrev-ref', 'HEAD']));
  const problems = runMinigameScopeGuard({ branch, base: option('base', 'origin/main') });
  process.exit(report(`game scope (${branch})`, problems) ? 0 : 1);
}
