import { git } from './shared.mjs';

const SLICES_DIR = 'src/minigames/';
const SHELL_FOLDERS = new Set(['kit', 'host']);

/** Engine files a new game may touch with a design review: the kind union, until ids come from the defs. */
export const ENGINE_EXCEPTIONS = ['src/engine/minigames/minigame.types.ts'];

const sliceOf = (file) => {
  if (!file.startsWith(SLICES_DIR)) return null;
  const [name, rest] = file.slice(SLICES_DIR.length).split('/');
  return rest === undefined || SHELL_FOLDERS.has(name) ? null : name;
};

/** `changes` are `git diff --name-status` rows; `knownSlices` are the slice folders on the base branch. */
export function engineClosedProblems(changes, knownSlices) {
  const added = changes
    .filter(({ status }) => status === 'A')
    .map(({ file }) => sliceOf(file))
    .filter((name) => name !== null && !knownSlices.includes(name));
  if (added.length === 0) return [];
  const touched = changes
    .map(({ file }) => file)
    .filter((file) => file.startsWith('src/engine/') && !ENGINE_EXCEPTIONS.includes(file));
  return touched.map(
    (file) =>
      `${file} changed in a PR that adds the game folder ${[...new Set(added)].join(', ')}. A new game needs no engine change; a new trigger or effect is a separate, design-reviewed PR.`
  );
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

/** The minigame program's own `mg/` branches move and reshape engine files by design, so they are exempt. */
export function runEngineClosedGuard({ branch, base }) {
  if (branch.startsWith('mg/')) return [];
  const changes = parseNameStatus(git(['diff', '--name-status', '-M', `${base}...HEAD`]));
  const tree = git(['ls-tree', '-d', '--name-only', base, SLICES_DIR]);
  const known = tree
    .split('\n')
    .filter(Boolean)
    .map((dir) => dir.slice(SLICES_DIR.length));
  return engineClosedProblems(changes, known);
}
