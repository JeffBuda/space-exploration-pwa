import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  APPROVED_PREFIXES,
  branchKindName,
  hasApprovedPrefix,
  isProtectedPath,
  normalizeBranch,
  protectedConfigProblems,
  resolveBranchName,
} from './protectedConfigGuard.mjs';

const GUARD_PATH = path.resolve('scripts/guards/protectedConfigGuard.mjs');

const PROTECTED = [
  'eslint.config.js',
  'eslint.config.ts',
  '.eslintrc.json',
  'eslint-rules/no-raw-html-controls-in-screens.cjs',
  'scripts/guards/someGuard.mjs',
  'scripts/guards/ratchet-baseline.json',
  'scripts/classify-changes.mjs',
  'scripts/classify-changes.test.mjs',
  'knip.json',
  'knip.production.json',
  '.dependency-cruiser.cjs',
  '.github/workflows/ci.yml',
];

const UNPROTECTED = ['src/engine/foo.ts', 'src/components/Bar.tsx', 'README.md', 'docs/a.md'];

describe('isProtectedPath', () => {
  it.each(PROTECTED)('flags %s', (file) => {
    expect(isProtectedPath(file)).toBe(true);
  });

  it.each(UNPROTECTED)('does not flag %s', (file) => {
    expect(isProtectedPath(file)).toBe(false);
  });

  it('normalizes backslashes and a leading ./', () => {
    expect(isProtectedPath('eslint-rules\\foo.cjs')).toBe(true);
    expect(isProtectedPath('./scripts/guards/run.mjs')).toBe(true);
    expect(isProtectedPath('src\\engine\\foo.ts')).toBe(false);
  });
});

describe('branch prefixes', () => {
  it.each(APPROVED_PREFIXES)('approves the %s prefix', (prefix) => {
    expect(hasApprovedPrefix(`${prefix}tighten-rules`)).toBe(true);
  });

  it.each(['feat/my-feature', 'game/signal-jammer', 'main', 'lintfix/x', ''])(
    'rejects %j',
    (branch) => {
      expect(hasApprovedPrefix(branch)).toBe(false);
    }
  );

  it('strips refs/heads/ from a full ref', () => {
    expect(normalizeBranch('refs/heads/lint/tighten-rules')).toBe('lint/tighten-rules');
    expect(hasApprovedPrefix('refs/heads/guards/add-prefix-check')).toBe(true);
  });

  it.each(APPROVED_PREFIXES)('approves the %s prefix behind the T3 harness t3/ name', (prefix) => {
    expect(hasApprovedPrefix(`t3/${prefix}tighten-rules`)).toBe(true);
    expect(hasApprovedPrefix(`refs/heads/t3/${prefix}tighten-rules`)).toBe(true);
  });

  it.each(['t3/feat/my-feature', 't3/pybot/s2-3-strings', 't3/', 't3/t3/lint/x'])(
    'rejects the harness-named %j when no approved prefix follows it',
    (branch) => {
      expect(hasApprovedPrefix(branch)).toBe(false);
    }
  );

  it.each([
    ['t3/pybot/s2-3-strings', 'pybot/s2-3-strings'],
    ['refs/heads/t3/lint/rules', 'lint/rules'],
    ['t3/tweak', 'tweak'],
    ['feat/x', 'feat/x'],
  ])('names the kind prefixes apply to: %s -> %s', (branch, name) => {
    expect(branchKindName(branch)).toBe(name);
  });

  it('resolves --branch before GITHUB_HEAD_REF', () => {
    expect(resolveBranchName('feat/x', { GITHUB_HEAD_REF: 'lint/y' })).toBe('feat/x');
    expect(resolveBranchName(null, { GITHUB_HEAD_REF: 'refs/heads/lint/y' })).toBe('lint/y');
    expect(resolveBranchName('  ', {})).toBe('');
  });
});

describe('protectedConfigProblems', () => {
  it.each(['feat/my-feature', 'game/signal-jammer'])(
    'fails protected files on %s and names every offender',
    (branch) => {
      const problems = protectedConfigProblems({ branch, files: PROTECTED });
      expect(problems[0]).toContain(`branch '${branch}'`);
      expect(problems[0]).toContain('lint/, guards/, slop-guard/');
      for (const file of PROTECTED) {
        expect(problems.join('\n')).toContain(`${file} is a protected guardrail/config file`);
      }
      expect(problems.at(-1)).toContain('revert the guardrail edit');
    }
  );

  it.each(['lint/tighten-rules', 'guards/add-prefix-check', 'slop-guard/ratchet'])(
    'passes protected files on %s',
    (branch) => {
      expect(protectedConfigProblems({ branch, files: PROTECTED })).toEqual([]);
    }
  );

  it('passes unprotected files on a feature branch', () => {
    expect(protectedConfigProblems({ branch: 'feat/my-feature', files: UNPROTECTED })).toEqual([]);
  });

  it('passes an empty diff on a feature branch', () => {
    expect(protectedConfigProblems({ branch: 'feat/my-feature', files: [] })).toEqual([]);
  });

  it('flags a protected file reported with backslashes', () => {
    const problems = protectedConfigProblems({
      branch: 'feat/my-feature',
      files: ['scripts\\guards\\run.mjs'],
    });
    expect(problems.join('\n')).toContain('scripts/guards/run.mjs is a protected');
  });
});

describe('protectedConfigGuard CLI against a real git history', () => {
  const gitIn = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

  const runGuard = (cwd, branch, base) =>
    spawnSync(process.execPath, [GUARD_PATH, `--branch=${branch}`, `--base=${base}`], {
      cwd,
      encoding: 'utf8',
    });

  it('catches a protected file edited in an earlier commit of a multi-commit PR', () => {
    const repo = mkdtempSync(path.join(tmpdir(), 'protected-config-guard-'));
    try {
      gitIn(repo, ['init', '-b', 'main']);
      gitIn(repo, ['config', 'user.email', 'guard@test.invalid']);
      gitIn(repo, ['config', 'user.name', 'Guard Test']);
      writeFileSync(path.join(repo, 'src.ts'), 'base\n');
      writeFileSync(path.join(repo, 'eslint.config.js'), 'base\n');
      gitIn(repo, ['add', '.']);
      gitIn(repo, ['commit', '-m', 'base']);

      gitIn(repo, ['checkout', '-b', 'feat/my-feature']);
      writeFileSync(path.join(repo, 'eslint.config.js'), 'weakened\n');
      gitIn(repo, ['add', '.']);
      gitIn(repo, ['commit', '-m', 'weaken the lint rules']);
      writeFileSync(path.join(repo, 'src.ts'), 'feature\n');
      gitIn(repo, ['add', '.']);
      gitIn(repo, ['commit', '-m', 'feature work only']);

      const blocked = runGuard(repo, 'feat/my-feature', 'main');
      expect(blocked.status).toBe(1);
      expect(blocked.stdout).toContain('eslint.config.js is a protected');
      expect(blocked.stdout).toContain("branch 'feat/my-feature'");

      const allowed = runGuard(repo, 'lint/tighten-rules', 'main');
      expect(allowed.status).toBe(0);
      expect(allowed.stdout).toContain('PASS protected config');
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
