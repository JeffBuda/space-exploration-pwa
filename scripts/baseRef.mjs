/**
 * The branch a change set is compared against.
 *
 * On a pull_request run GitHub Actions exports GITHUB_BASE_REF (the branch the PR
 * targets). Stacked PRs target the branch below them, not main, so every script that
 * diffs a PR must start from this value and never from a hardcoded main. Anywhere else
 * (a push to main, a local run) there is no PR base and main is the comparison.
 */
export const DEFAULT_BASE_BRANCH = 'main';

export function resolveBaseRef(env = process.env) {
  const branch = env.GITHUB_BASE_REF?.trim();
  return `origin/${branch || DEFAULT_BASE_BRANCH}`;
}
