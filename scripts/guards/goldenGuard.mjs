import { git } from './shared.mjs';

const SLICES_DIR = 'src/minigames/';
const GOLDEN_FILE = /^src\/minigames\/([a-z0-9]+(?:-[a-z0-9]+)*)\/golden\.ts$/;

export const goldenFileOf = (slug) => `${SLICES_DIR}${slug}/golden.ts`;
export const ledgerFileOf = (slug) => `docs/starbot/decisions/minigames/${slug}.md`;

const HASH_LINE = /^[+-]export const [A-Z0-9_]+_GOLDEN_HASH\b/m;
const LEDGER_ROW = /^\+\| MG-[A-Z0-9-]+-\d+ \|/m;

export const goldenHashChanged = (diff) => HASH_LINE.test(diff);
export const ledgerRowAdded = (diff) => LEDGER_ROW.test(diff);

/** The games whose golden hash a change of these files moves, by slug. */
export function goldenSlugsOf(changedFiles) {
  return changedFiles
    .map((file) => GOLDEN_FILE.exec(file)?.[1])
    .filter((slug) => slug !== undefined);
}

export function goldenProblems(slug, goldenDiff, ledgerDiff) {
  if (!goldenHashChanged(goldenDiff) || ledgerRowAdded(ledgerDiff)) return [];
  return [
    `${goldenFileOf(slug)} changed its golden hash without a new row in ${ledgerFileOf(slug)}. Say why the verdicts changed.`,
  ];
}

export function runGoldenGuard({ base }) {
  const range = `${base}...HEAD`;
  const changed = git(['diff', '--name-only', '--no-renames', range]).split('\n').filter(Boolean);
  const diff = (file) => git(['diff', '-U0', range, '--', file]);
  return goldenSlugsOf(changed).flatMap((slug) =>
    goldenProblems(slug, diff(goldenFileOf(slug)), diff(ledgerFileOf(slug)))
  );
}
