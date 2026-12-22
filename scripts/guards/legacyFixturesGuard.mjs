import { hasApprovedPrefix, normalizeBranch, normalizePath } from './protectedConfigGuard.mjs';
import { git, report } from './shared.mjs';

/**
 * Append-only guard for frozen historical upgrade fixtures under `src/test/legacyFixtures/`.
 *
 * Feature/fix branches may ADD new frozen fixtures, never modify, rename, or delete existing
 * ones — otherwise a schema refactor can silently rewrite legacy test inputs to match the
 * new schema (as happened with `'recon'`/`'survey'` probe logs in PR #404).
 */
export const LEGACY_FIXTURES_PREFIX = 'src/test/legacyFixtures/';

/** Parse `git diff --name-status` lines into `{ status, path }` records. */
export function parseNameStatus(text) {
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('\t');
      const status = parts[0]?.trim() ?? '';
      // For renames (`R100\told\tnew`), parts[1] is the original frozen fixture path.
      const path = normalizePath(parts[1] ?? '');
      return { status, path };
    })
    .filter((entry) => entry.path !== '');
}

/** Pure verdict: returns problem descriptions for any modified/deleted/renamed legacy fixture. */
export function legacyFixtureProblems({ branch, changes }) {
  if (hasApprovedPrefix(branch)) return [];
  const offending = changes.filter(
    ({ status, path }) => path.startsWith(LEGACY_FIXTURES_PREFIX) && !status.startsWith('A')
  );
  if (offending.length === 0) return [];
  const name = normalizeBranch(branch) || '(detached HEAD)';
  return [
    `branch '${name}' modified or removed append-only legacy upgrade fixtures under ${LEGACY_FIXTURES_PREFIX}`,
    ...offending.map(
      ({ status, path }) =>
        `${path} (${status}) is a frozen legacy fixture — add a new fixture instead of rewriting history`
    ),
    'Legacy fixtures are append-only so upgrades from older releases stay tested. Use a guards/ branch only if a fixture is genuinely corrupt.',
  ];
}

function tryGit(args) {
  try {
    return git(args);
  } catch {
    return null;
  }
}

function diffStatusAgainst(base) {
  const candidates = [
    base,
    base?.startsWith('origin/') ? base.slice('origin/'.length) : null,
    'origin/main',
    'main',
  ].filter(Boolean);
  for (const candidate of [...new Set(candidates)]) {
    const out = tryGit([
      'diff',
      '--name-status',
      '-M',
      `${candidate}...HEAD`,
      '--',
      LEGACY_FIXTURES_PREFIX,
    ]);
    if (out !== null) return parseNameStatus(out);
  }
  return [];
}

export function runLegacyFixturesGuard({ branch, base }) {
  return legacyFixtureProblems({ branch, changes: diffStatusAgainst(base) });
}

const option = (name, fallback) =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;

if (process.argv[1]?.endsWith('legacyFixturesGuard.mjs')) {
  const baseEnv = process.env.GITHUB_BASE_REF?.trim();
  const branch =
    option('branch', process.env.GITHUB_HEAD_REF || '') ||
    normalizeBranch(git(['rev-parse', '--abbrev-ref', 'HEAD']));
  const problems = runLegacyFixturesGuard({
    branch,
    base: option('base', baseEnv ? `origin/${baseEnv}` : 'origin/main'),
  });
  process.exit(report(`legacy fixtures append-only (${branch})`, problems) ? 0 : 1);
}
