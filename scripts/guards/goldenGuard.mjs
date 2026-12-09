import { git } from './shared.mjs';

export const GOLDEN_FILE = 'src/lib/minigameGolden.ts';
export const DECISIONS_FILE = 'docs/starbot/DECISIONS.md';

const HASH_LINE = /^[+-]\s*export const MINIGAME_GOLDEN_HASH\b/m;
const DECISION_ROW = /^\+\| D-\d+ /m;

export const goldenHashChanged = (diff) => HASH_LINE.test(diff);
export const decisionRowAdded = (diff) => DECISION_ROW.test(diff);

export function goldenProblems(goldenDiff, decisionsDiff) {
  if (!goldenHashChanged(goldenDiff) || decisionRowAdded(decisionsDiff)) return [];
  return [
    `MINIGAME_GOLDEN_HASH changed in ${GOLDEN_FILE} without a new decision row in ${DECISIONS_FILE}. Say why the verdicts changed.`,
  ];
}

export function runGoldenGuard({ base }) {
  const diff = (file) => git(['diff', '-U0', `${base}...HEAD`, '--', file]);
  return goldenProblems(diff(GOLDEN_FILE), diff(DECISIONS_FILE));
}
