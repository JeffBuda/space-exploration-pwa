import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  VersionDerivationError,
  currentVersion,
  deriveVersion,
  formatVersion,
  parseVersion,
} from './derivedVersion.mjs';

const IDENTITY = {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};

let repo;

function git(args, cwd = repo) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...IDENTITY },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function writePackage(version, extra = '') {
  writeFileSync(
    join(repo, 'package.json'),
    `{\n  "name": "game",\n  "version": "${version}",\n  "dependencies": {\n    "left-pad": "^1.0.0"${extra}\n  }\n}\n`
  );
}

function commit(message) {
  git(['add', '-A']);
  git(['commit', '-q', '-m', message]);
}

function commitFile(name) {
  writeFileSync(join(repo, name), name);
  commit(`add ${name}`);
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'derived-version-'));
  git(['init', '-q', '-b', 'main']);
  writePackage('1.0.1');
  commit('baseline');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe('parseVersion and formatVersion', () => {
  it('round-trips a release and a prerelease', () => {
    expect(formatVersion(parseVersion('2.10.3'))).toBe('2.10.3');
    expect(formatVersion(parseVersion('1.1.0-rc.1'))).toBe('1.1.0-rc.1');
  });

  it('rejects anything that is not MAJOR.MINOR.PATCH', () => {
    expect(() => parseVersion('1.0')).toThrow(VersionDerivationError);
    expect(() => parseVersion('v1.0.0')).toThrow(/not a MAJOR.MINOR.PATCH/);
  });
});

describe('currentVersion in a real repository', () => {
  it('is the baseline on the commit that set it', () => {
    expect(currentVersion({ cwd: repo })).toBe('1.0.1');
  });

  it('adds one patch for every commit after the baseline', () => {
    commitFile('a');
    commitFile('b');
    expect(currentVersion({ cwd: repo })).toBe('1.0.3');
  });

  it('counts a merged branch once, however many commits it carries', () => {
    git(['switch', '-q', '-c', 'feature']);
    commitFile('f1');
    commitFile('f2');
    commitFile('f3');
    git(['switch', '-q', 'main']);
    git(['merge', '-q', '--no-ff', '-m', 'merge feature', 'feature']);
    expect(currentVersion({ cwd: repo })).toBe('1.0.2');
  });

  it('starts counting again from a new baseline', () => {
    commitFile('a');
    commitFile('b');
    writePackage('1.1.0');
    commit('bump the minor');
    expect(currentVersion({ cwd: repo })).toBe('1.1.0');
    commitFile('c');
    expect(currentVersion({ cwd: repo })).toBe('1.1.1');
  });

  it('keeps counting through package.json edits that leave the baseline alone', () => {
    commitFile('a');
    writePackage('1.0.1', ',\n    "right-pad": "^2.0.0"');
    commit('add a dependency');
    expect(currentVersion({ cwd: repo })).toBe('1.0.3');
  });

  it('shows an edited baseline before it is committed', () => {
    commitFile('a');
    writePackage('1.2.0');
    expect(currentVersion({ cwd: repo })).toBe('1.2.0');
  });

  it('returns a prerelease baseline unchanged', () => {
    writePackage('1.1.0-rc.1');
    commit('start the release candidate');
    commitFile('a');
    expect(currentVersion({ cwd: repo })).toBe('1.1.0-rc.1');
  });
});

describe('when the history cannot be counted', () => {
  it('refuses a shallow clone and says how to fix the checkout', () => {
    commitFile('a');
    commitFile('b');
    const clone = join(repo, '..', `${repo.split('/').pop()}-shallow`);
    git(['clone', '-q', '--depth', '1', `file://${repo}`, clone], tmpdir());
    try {
      expect(() => currentVersion({ cwd: clone })).toThrow(/fetch-depth: 0/);
      expect(currentVersion({ cwd: clone, fallbackToBaseline: true })).toBe('1.0.1');
    } finally {
      rmSync(clone, { recursive: true, force: true });
    }
  });

  it('falls back to the baseline outside a git repository only when asked to', () => {
    const plain = mkdtempSync(join(tmpdir(), 'derived-version-plain-'));
    try {
      writeFileSync(join(plain, 'package.json'), '{ "version": "3.2.1" }\n');
      expect(() => currentVersion({ cwd: plain })).toThrow();
      expect(currentVersion({ cwd: plain, fallbackToBaseline: true })).toBe('3.2.1');
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  });
});

describe('deriveVersion with a scripted git', () => {
  const answers = (table) => (args) => {
    const key = args.join(' ');
    const hit = Object.entries(table).find(([prefix]) => key.startsWith(prefix));
    if (!hit) throw new Error(`unexpected git ${key}`);
    return hit[1];
  };

  it('treats a baseline with no recorded commit as zero merges', () => {
    const git = answers({
      'rev-parse --is-shallow-repository': 'false',
      'show HEAD:package.json': '{"version":"1.0.1"}',
      'log -1': '',
    });
    expect(deriveVersion({ packageVersion: '1.0.1', git })).toBe('1.0.1');
  });

  it('rejects a commit count that is not a number', () => {
    const git = answers({
      'rev-parse --is-shallow-repository': 'false',
      'show HEAD:package.json': '{"version":"1.0.1"}',
      'log -1': 'abc123',
      'rev-list --count': 'not-a-number',
    });
    expect(() => deriveVersion({ packageVersion: '1.0.1', git })).toThrow(/commit count/);
  });

  it('ignores a package.json at HEAD that has no version', () => {
    const git = answers({
      'rev-parse --is-shallow-repository': 'false',
      'show HEAD:package.json': '{}',
    });
    expect(deriveVersion({ packageVersion: '1.0.1', git })).toBe('1.0.1');
  });
});
