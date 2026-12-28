// The game's version number is derived from git, so no commit has to carry a version bump.
//
// `version` in package.json is the baseline. A build's version is that baseline plus one patch
// for every commit on main's first-parent line since the commit that last changed the baseline:
// a squash-merged or merge-committed PR is one commit, so each merged PR raises the patch by one.
// Raise the minor or major number by editing the baseline (`npm version <v> --no-git-tag-version`);
// the commit that does it carries exactly that version.
//
//   node scripts/version/current.mjs        prints the version of the checked-out commit
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GIT_EXECUTABLE } from '../guards/shared.mjs';

const VERSION = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/;

/** The top-level key of a prettier-formatted package.json: nested "version" keys sit deeper. */
const BASELINE_LINE = '^  "version": ';

export class VersionDerivationError extends Error {
  name = 'VersionDerivationError';
}

export function parseVersion(text) {
  const match = VERSION.exec(text);
  if (!match) {
    throw new VersionDerivationError(`"${text}" is not a MAJOR.MINOR.PATCH version`);
  }
  const [, major, minor, patch, prerelease = ''] = match;
  return { major: Number(major), minor: Number(minor), patch: Number(patch), prerelease };
}

export function formatVersion({ major, minor, patch, prerelease }) {
  return `${major}.${minor}.${patch}${prerelease}`;
}

export function runGit(args, cwd) {
  return execFileSync(GIT_EXECUTABLE, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** package.json at HEAD, or null when the repository has no commit yet. */
function committedVersion(git) {
  try {
    const parsed = JSON.parse(git(['show', 'HEAD:package.json']));
    return typeof parsed.version === 'string' ? parsed.version : null;
  } catch {
    return null;
  }
}

function mergesSinceBaseline(git) {
  const baselineCommit = git([
    'log',
    '-1',
    '--first-parent',
    '--format=%H',
    `-G${BASELINE_LINE}`,
    '--',
    'package.json',
  ]);
  if (baselineCommit === '') return 0;
  const count = Number(git(['rev-list', '--count', '--first-parent', `${baselineCommit}..HEAD`]));
  if (!Number.isInteger(count)) {
    throw new VersionDerivationError('git did not return a commit count');
  }
  return count;
}

/**
 * The version of HEAD. `packageVersion` is the baseline from package.json and `git(args)` runs git
 * in the repository and returns trimmed stdout.
 */
export function deriveVersion({ packageVersion, git }) {
  const baseline = parseVersion(packageVersion);
  if (baseline.prerelease !== '') return packageVersion;
  if (git(['rev-parse', '--is-shallow-repository']) === 'true') {
    throw new VersionDerivationError(
      'the clone is shallow, so commits cannot be counted: fetch full history (actions/checkout `fetch-depth: 0`)'
    );
  }
  if (committedVersion(git) !== packageVersion) return packageVersion;
  return formatVersion({ ...baseline, patch: baseline.patch + mergesSinceBaseline(git) });
}

function readBaseline(cwd) {
  return JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')).version;
}

/**
 * The version of the checked-out commit in `cwd`. With `fallbackToBaseline`, a build that has no
 * usable git history (a shallow CI clone, a source archive) gets the package.json baseline
 * instead of an error.
 */
export function currentVersion({
  cwd = process.cwd(),
  fallbackToBaseline = false,
  git = (args) => runGit(args, cwd),
} = {}) {
  const packageVersion = readBaseline(cwd);
  try {
    return deriveVersion({ packageVersion, git });
  } catch (error) {
    if (fallbackToBaseline) return packageVersion;
    throw error;
  }
}
