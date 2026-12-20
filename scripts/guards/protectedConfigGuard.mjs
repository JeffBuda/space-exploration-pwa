import { git, report } from './shared.mjs';

// Guardrail and build-configuration files may only change on a branch whose name
// starts with one of these prefixes, so a feature/game/fix PR cannot weaken the
// lint rules, slop guards or CI that judge it. CI runs this guard from the base
// branch (see the `slop-guards` job in .github/workflows/ci.yml), so a PR cannot
// edit this file to make a disallowed change pass.
export const APPROVED_PREFIXES = ['lint/', 'guards/', 'slop-guard/'];

const PROTECTED_PATTERNS = [
  /^eslint\.config\.[^/]+$/,
  /^\.eslintrc(\.[^/]+)?$/,
  /^eslint-rules\//,
  /^scripts\/guards\//,
  /^scripts\/classify-changes(\.test)?\.mjs$/,
  /^knip\.[^/]+$/,
  /^\.dependency-cruiser\.[^/]+$/,
  /^\.github\/workflows\//,
];

export const normalizePath = (file) => (file ?? '').replace(/\\/g, '/').trim().replace(/^\.\//, '');

export const normalizeBranch = (branch) => (branch ?? '').trim().replace(/^refs\/heads\//, '');

// The T3 harness names each branch `t3/<name>`, so the kind prefixes apply to `<name>`.
const HARNESS_PREFIX = 't3/';

/** The name the branch-kind prefixes (`lint/`, `pybot/`, `game/`, ...) are matched against. */
export const branchKindName = (branch) => {
  const name = normalizeBranch(branch);
  return name.startsWith(HARNESS_PREFIX) ? name.slice(HARNESS_PREFIX.length) : name;
};

/** `--branch` first, then the PR head ref GitHub Actions exports, else the checked-out branch. */
export function resolveBranchName(explicit, env = process.env) {
  const fromEnv = env.GITHUB_HEAD_REF?.trim();
  const branch = explicit?.trim() ? explicit : fromEnv;
  return normalizeBranch(branch ?? '');
}

export function hasApprovedPrefix(branch) {
  const name = branchKindName(branch);
  return APPROVED_PREFIXES.some((prefix) => name.startsWith(prefix));
}

export function isProtectedPath(file) {
  const path = normalizePath(file);
  return PROTECTED_PATTERNS.some((pattern) => pattern.test(path));
}

export function protectedFilesOf(files) {
  return [...new Set(files.map(normalizePath).filter(isProtectedPath))].sort((a, b) =>
    a.localeCompare(b)
  );
}

export function protectedConfigProblems({ branch, files }) {
  const offending = protectedFilesOf(files);
  if (offending.length === 0 || hasApprovedPrefix(branch)) return [];
  const name = normalizeBranch(branch) || '(detached HEAD)';
  return [
    `branch '${name}' may not modify protected guardrail/config files (allowed prefixes: ${APPROVED_PREFIXES.join(', ')})`,
    ...offending.map((file) => `${file} is a protected guardrail/config file`),
    'Move the guardrail change to a lint/, guards/ or slop-guard/ branch, or revert the guardrail edit and fix the underlying code/test instead.',
  ];
}

function tryGit(args) {
  try {
    return git(args);
  } catch {
    return null;
  }
}

function diffFiles(args) {
  const out = tryGit(['diff', '--name-only', '--diff-filter=ACMRD', ...args]);
  return out === null ? null : out.split('\n').map(normalizePath).filter(Boolean);
}

/**
 * Every file the PR touches against `base`: the full `base...HEAD` range, so a
 * protected file edited in an earlier commit is caught even when the latest
 * commit only touches src/. Falls back to the unprefixed ref, then origin/main,
 * then the last commit alone, when the base ref is not available locally.
 */
export function changedFilesAgainst(base) {
  const candidates = [
    base,
    base?.startsWith('origin/') ? base.slice('origin/'.length) : null,
    'origin/main',
    'main',
  ].filter(Boolean);
  for (const candidate of [...new Set(candidates)]) {
    const files = diffFiles([`${candidate}...HEAD`]);
    if (files !== null) return files;
  }
  return diffFiles(['HEAD^', 'HEAD']) ?? [];
}

export function runProtectedConfigGuard({ branch, base }) {
  return protectedConfigProblems({ branch, files: changedFilesAgainst(base) });
}

const option = (name, fallback) =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;

if (process.argv[1]?.endsWith('protectedConfigGuard.mjs')) {
  const baseEnv = process.env.GITHUB_BASE_REF?.trim();
  const branch =
    resolveBranchName(option('branch', null)) ||
    normalizeBranch(git(['rev-parse', '--abbrev-ref', 'HEAD']));
  const problems = runProtectedConfigGuard({
    branch,
    base: option('base', baseEnv ? `origin/${baseEnv}` : 'origin/main'),
  });
  process.exit(report(`protected config (${branch})`, problems) ? 0 : 1);
}
