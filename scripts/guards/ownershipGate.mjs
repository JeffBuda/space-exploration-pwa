import { existsSync } from 'node:fs';
import { git, matchesAny } from './shared.mjs';
import { HANDOFF_DIR, MINIGAME_HANDOFF_DIR } from './handoffLint.mjs';
import { parseHandoff } from './handoffFile.mjs';

export const ALWAYS_ALLOWED = ['docs/starbot/**', 'docs/minigames/**', 'docs/CODEBASE_SNAPSHOT.md'];

export function handoffOfBranch(branch) {
  const starbot = /^w(\d+)\//.exec(branch);
  if (starbot) return { id: `W${starbot[1]}`, file: `${HANDOFF_DIR}/W${starbot[1]}.md` };
  const minigame = /^mg\/([a-z])(\d+)-/.exec(branch);
  if (!minigame) return null;
  const id = `${minigame[1].toUpperCase()}${minigame[2]}`;
  return { id, file: `${MINIGAME_HANDOFF_DIR}/${id}.md` };
}

export function filesOutsideOwnership(changedFiles, owns, mustNotTouch = []) {
  const allowed = [...ALWAYS_ALLOWED, ...owns];
  return changedFiles.filter(
    (file) =>
      !matchesAny(file, allowed) ||
      (matchesAny(file, mustNotTouch) && !matchesAny(file, ALWAYS_ALLOWED))
  );
}

export function runOwnershipGate({ branch, base }) {
  const target = handoffOfBranch(branch);
  if (target === null) return [];
  if (!existsSync(target.file)) return [`branch ${branch} has no ${target.file}`];
  const handoff = parseHandoff(target.file);
  const changed = git(['diff', '--name-only', `${base}...HEAD`])
    .split('\n')
    .filter((file) => file !== '');
  return filesOutsideOwnership(changed, handoff?.owns ?? [], handoff?.must_not_touch ?? []).map(
    (file) => `${file} is outside the files ${target.id} owns`
  );
}
