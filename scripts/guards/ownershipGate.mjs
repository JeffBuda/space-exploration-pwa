import { git, matchesAny, toLf } from './shared.mjs';
import { HANDOFF_DIR } from './handoffLint.mjs';
import { parseFrontMatter } from './handoffFile.mjs';

export const ALWAYS_ALLOWED = ['docs/starbot/**', 'docs/CODEBASE_SNAPSHOT.md'];

export function handoffOfBranch(branch) {
  const starbot = /^w(\d+)\//.exec(branch);
  if (!starbot) return null;
  return { id: `W${starbot[1]}`, file: `${HANDOFF_DIR}/W${starbot[1]}.md` };
}

export function filesOutsideOwnership(changedFiles, owns, mustNotTouch = []) {
  const allowed = [...ALWAYS_ALLOWED, ...owns];
  return changedFiles.filter(
    (file) =>
      !matchesAny(file, allowed) ||
      (matchesAny(file, mustNotTouch) && !matchesAny(file, ALWAYS_ALLOWED))
  );
}

/** The handoff as the base branch has it: a PR cannot widen the scope it is judged by. */
function handoffOnBase(base, file) {
  try {
    return parseFrontMatter(toLf(git(['show', `${base}:${file}`])));
  } catch {
    return undefined;
  }
}

export function runOwnershipGate({ branch, base }) {
  const target = handoffOfBranch(branch);
  if (target === null) return [];
  const handoff = handoffOnBase(base, target.file);
  if (handoff === undefined) return [`branch ${branch} has no ${target.file} on ${base}`];
  const changed = git(['diff', '--name-only', `${base}...HEAD`])
    .split('\n')
    .filter((file) => file !== '');
  return filesOutsideOwnership(changed, handoff?.owns ?? [], handoff?.must_not_touch ?? []).map(
    (file) => `${file} is outside the files ${target.id} owns`
  );
}
