import { existsSync } from 'node:fs';
import { git, matchesAny } from './shared.mjs';
import { HANDOFF_DIR } from './handoffLint.mjs';
import { parseHandoff } from './handoffFile.mjs';

export const ALWAYS_ALLOWED = ['docs/starbot/**', 'docs/CODEBASE_SNAPSHOT.md'];

export const workstreamOfBranch = (branch) => /^w(\d+)\//.exec(branch)?.[1] ?? null;

export function filesOutsideOwnership(changedFiles, owns, mustNotTouch = []) {
  const allowed = [...ALWAYS_ALLOWED, ...owns];
  return changedFiles.filter(
    (file) =>
      !matchesAny(file, allowed) ||
      (matchesAny(file, mustNotTouch) && !matchesAny(file, ALWAYS_ALLOWED))
  );
}

export function runOwnershipGate({ branch, base }) {
  const number = workstreamOfBranch(branch);
  if (number === null) return [];
  const handoffFile = `${HANDOFF_DIR}/W${number}.md`;
  if (!existsSync(handoffFile)) return [`branch ${branch} has no ${handoffFile}`];
  const handoff = parseHandoff(handoffFile);
  const changed = git(['diff', '--name-only', `${base}...HEAD`])
    .split('\n')
    .filter((file) => file !== '');
  return filesOutsideOwnership(changed, handoff?.owns ?? [], handoff?.must_not_touch ?? []).map(
    (file) => `${file} is outside the files W${number} owns`
  );
}
