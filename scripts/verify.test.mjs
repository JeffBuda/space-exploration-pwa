import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  baseFromArgs,
  buildSummary,
  COVERAGE_GATE,
  DOCS_ONLY_GATES,
  excerptOf,
  FAST_GATES,
  formatLine,
  fullFromArgs,
  GATES,
  gateArgs,
  isDocsOnly,
  runGate,
  runLogged,
  runPool,
  selectGates,
  skipped,
  slowTestEnv,
  STATIC_GATES,
  summarize,
  TEST_GATE,
} from './verify.mjs';
import { createMemo, memoKey } from './gateMemo.mjs';
import { failingTests } from './vitestReport.mjs';

const guardsGate = GATES.find((gate) => gate.name === 'guards');

describe('verify gate list', () => {
  it('runs every Pre-Completion Checklist gate, with diff-coverage after the tests', () => {
    expect(GATES.map((gate) => gate.name)).toEqual([
      'lint',
      'format',
      'typecheck',
      'knip',
      'knip:prod',
      'depcruise',
      'guards',
      'test',
    ]);
    expect(COVERAGE_GATE.name).toBe('diff-coverage');
  });

  it('passes the base branch to guards and diff-coverage', () => {
    expect(gateArgs(guardsGate, 'origin/dev')).toEqual([
      'run',
      'guards',
      '--',
      '--base=origin/dev',
    ]);
    expect(gateArgs(COVERAGE_GATE, 'origin/dev')).toEqual([
      'run',
      'diff-coverage',
      '--',
      '--compare-branch=origin/dev',
    ]);
  });

  it('runs a gate with no extra options as a plain npm script', () => {
    expect(gateArgs({ name: 'lint', script: 'lint' }, 'origin/main')).toEqual(['run', 'lint']);
  });

  it('defaults the base to origin/main and accepts --base=<branch>', () => {
    expect(baseFromArgs([])).toBe('origin/main');
    expect(baseFromArgs(['--base=origin/feature'])).toBe('origin/feature');
  });
});

describe('verify output', () => {
  it('prints a passing gate with its duration on one line', () => {
    expect(formatLine({ name: 'lint', status: 'pass', seconds: 6.4 })).toMatch(
      /^PASS\s+lint\s+6\.4s$/
    );
  });

  it('prints a failing gate with the path of its full log', () => {
    const line = formatLine({
      name: 'typecheck',
      status: 'fail',
      seconds: 4,
      logPath: 'artifacts/verify/typecheck.log',
    });
    expect(line).toMatch(/^FAIL\s+typecheck\s+4\.0s\s+artifacts\/verify\/typecheck\.log$/);
  });

  it('prints a skipped gate with its reason', () => {
    expect(formatLine(skipped(COVERAGE_GATE, 'needs a passing test gate'))).toMatch(
      /^SKIP\s+diff-coverage\s+needs a passing test gate$/
    );
  });

  it('keeps only the lines that name a failure', () => {
    const log = ['checking files', 'src/a.ts(1,1): error TS2322: bad type', 'done'].join('\n');
    expect(excerptOf(log)).toBe('src/a.ts(1,1): error TS2322: bad type');
  });

  it('falls back to the last lines of a log with no failure lines', () => {
    const log = Array.from({ length: 50 }, (_, index) => `line ${index}`).join('\n');
    expect(excerptOf(log, 3)).toBe('line 47\nline 48\nline 49');
  });

  it('caps the failure lines it prints', () => {
    const log = Array.from({ length: 10 }, (_, index) => `error ${index}`).join('\n');
    expect(excerptOf(log, 2)).toBe('error 0\nerror 1');
  });

  it('reports PASS only when no gate failed, counting skipped gates separately', () => {
    const results = [
      { name: 'lint', status: 'pass' },
      { name: 'diff-coverage', status: 'skip' },
    ];
    expect(summarize(results, 12.4)).toEqual({
      failed: 0,
      text: 'verify PASS: 1 passed (0 cached), 0 failed, 1 skipped in 12s',
    });
  });

  it('reports FAIL and the failure count when a gate failed', () => {
    const results = [
      { name: 'lint', status: 'fail' },
      { name: 'knip', status: 'pass' },
    ];
    expect(summarize(results, 90).text).toBe(
      'verify FAIL: 1 passed (0 cached), 1 failed, 0 skipped in 90s'
    );
    expect(summarize(results, 90).failed).toBe(1);
  });
});

describe('runPool', () => {
  it('never runs more tasks at once than the limit, and runs them all', async () => {
    let active = 0;
    let peak = 0;
    const ran = [];
    const task = (id) => async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      ran.push(id);
    };

    await runPool([1, 2, 3, 4, 5].map(task), 2);

    expect(peak).toBe(2);
    expect(ran).toHaveLength(5);
  });
});

describe('runLogged', () => {
  let dir;

  beforeAll(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'verify-test-'));
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('saves stdout to the log and resolves with exit code 0', async () => {
    const logPath = path.join(dir, 'ok.log');
    const code = await runLogged(process.execPath, ['-e', 'console.log("hello")'], logPath);
    expect(code).toBe(0);
    expect(readFileSync(logPath, 'utf8')).toContain('hello');
  });

  it('resolves with the failing exit code and saves stderr to the log', async () => {
    const logPath = path.join(dir, 'fail.log');
    const script = 'console.error("boom"); process.exit(3)';
    const code = await runLogged(process.execPath, ['-e', script], logPath);
    expect(code).toBe(3);
    expect(readFileSync(logPath, 'utf8')).toContain('boom');
  });

  it('treats a command that cannot start as a failed gate', async () => {
    const logPath = path.join(dir, 'missing.log');
    expect(await runLogged('verify-no-such-command', [], logPath)).toBe(1);
  });
});

describe('documentation-only minimum suite', () => {
  it('is true when every changed file is documentation', () => {
    expect(isDocsOnly(['docs/starbot/PLAN.md'])).toBe(true);
    expect(isDocsOnly(['README.md', 'docs/a/b.md', '.claude/skills/x/SKILL.md'])).toBe(true);
  });

  it('is false for a code, test, script or workflow change', () => {
    expect(isDocsOnly(['docs/a.md', 'src/App.tsx'])).toBe(false);
    expect(isDocsOnly(['scripts/verify.mjs'])).toBe(false);
    expect(isDocsOnly(['.github/workflows/ci.yml'])).toBe(false);
  });

  it('is false for an empty change (nothing verified yet)', () => {
    expect(isDocsOnly([])).toBe(false);
  });

  it('selects only the format and guards gates for a documentation-only change', () => {
    expect(DOCS_ONLY_GATES).toEqual(['format', 'guards']);
    expect(selectGates(['docs/a.md']).map((gate) => gate.name)).toEqual(['format', 'guards']);
  });

  it('runs every gate for a code change, and when --full forces it', () => {
    expect(selectGates(['src/App.tsx'])).toBe(GATES);
    expect(selectGates(['docs/a.md'], { full: true })).toBe(GATES);
    expect(fullFromArgs(['--full'])).toBe(true);
    expect(fullFromArgs(['--base=origin/main'])).toBe(false);
  });
});

describe('slowTestEnv', () => {
  it('sets RUN_SLOW_TESTS for a change to non-test engine code', () => {
    expect(slowTestEnv(['src/engine/mining.ts'])).toEqual({ RUN_SLOW_TESTS: '1' });
  });

  it('leaves the slow tests off for a change outside the engine', () => {
    expect(slowTestEnv(['src/minigames/signal-jammer/sim.ts', 'docs/a.md'])).toEqual({
      RUN_SLOW_TESTS: '',
    });
  });

  it('leaves the slow tests off for an engine test alone', () => {
    expect(slowTestEnv(['src/engine/mining.test.ts'])).toEqual({ RUN_SLOW_TESTS: '' });
  });
});

describe('check:fast and the static gates', () => {
  it('runs every static gate including guards, but not the tests or diff-coverage', () => {
    expect(FAST_GATES.map((gate) => gate.name)).toEqual([
      'lint',
      'format',
      'typecheck',
      'knip',
      'knip:prod',
      'depcruise',
      'guards',
    ]);
    expect(STATIC_GATES).toContain(FAST_GATES[0]);
    expect(TEST_GATE.name).toBe('test');
  });

  it('selects the static set for --fast, whatever the change', () => {
    expect(selectGates(['src/App.tsx'], { fast: true })).toBe(FAST_GATES);
    expect(selectGates(['docs/a.md'], { fast: true })).toBe(FAST_GATES);
  });
});

describe('gate memo', () => {
  const tree = 'abc123';

  it('keys a gate by its tree, so the same tree gives the same key and a new tree a new key', () => {
    const lint = GATES[0];
    const key = memoKey(lint, { tree, base: 'origin/main', branch: 'b', env: {} });
    expect(memoKey(lint, { tree, base: 'origin/dev', branch: 'c', env: {} })).toBe(key);
    expect(memoKey(lint, { tree: 'def456', base: 'origin/main', branch: 'b', env: {} })).not.toBe(
      key
    );
  });

  it('keys guards and diff-coverage by the base and branch they read', () => {
    const guards = GATES.find((gate) => gate.name === 'guards');
    const onMain = memoKey(guards, { tree, base: 'origin/main', branch: 'b', env: {} });
    expect(memoKey(guards, { tree, base: 'origin/dev', branch: 'b', env: {} })).not.toBe(onMain);
    expect(memoKey(COVERAGE_GATE, { tree, base: 'origin/main', branch: 'b', env: {} })).not.toBe(
      memoKey(COVERAGE_GATE, { tree, base: 'origin/dev', branch: 'b', env: {} })
    );
  });

  it('keys the test gate by the slow-test setting, which changes what it runs', () => {
    const on = memoKey(TEST_GATE, { tree, base: 'origin/main', env: { RUN_SLOW_TESTS: '1' } });
    const off = memoKey(TEST_GATE, { tree, base: 'origin/main', env: { RUN_SLOW_TESTS: '' } });
    expect(on).not.toBe(off);
  });

  it('runs a gate once, then reports it cached on the same tree without running it', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'verify-memo-'));
    try {
      const memo = createMemo(dir);
      const options = { base: 'origin/main', logDir: dir, env: {}, memo, context: { tree } };
      const gate = { name: 'memo-probe', script: 'typecheck' };
      const key = memoKey(gate, { tree, base: 'origin/main', env: {} });
      memo.store(gate, key, { gate: gate.name, tree });
      const again = await runGate(gate, options);
      expect(again.status).toBe('cached');
      expect(formatLine(again)).toMatch(/^PASS\s+memo-probe\s+cached: passed on this tree$/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('verify summary', () => {
  it('lists every gate and the failing tests, with the verdict', () => {
    const summary = buildSummary({
      results: [
        { name: 'lint', status: 'pass', seconds: 1.234, logPath: 'artifacts/verify/lint.log' },
        { name: 'test', status: 'fail', seconds: 60, logPath: 'artifacts/verify/test.log' },
        { name: 'diff-coverage', status: 'skip', reason: 'needs a passing test gate' },
      ],
      base: 'origin/main',
      branch: 'feature',
      tree: 'abc',
      seconds: 61.26,
      failingTests: [{ file: 'src/a.test.ts', name: 'a > fails' }],
    });
    expect(summary.verdict).toBe('FAIL');
    expect(summary.seconds).toBe(61.3);
    expect(summary.gates[0]).toEqual({
      name: 'lint',
      status: 'pass',
      seconds: 1.2,
      log: 'artifacts/verify/lint.log',
      reason: null,
    });
    expect(summary.gates[2].reason).toBe('needs a passing test gate');
    expect(summary.failingTests).toEqual([{ file: 'src/a.test.ts', name: 'a > fails' }]);
  });

  it('reads the failing tests out of a Vitest JSON report', () => {
    const root = '/repo';
    const report = {
      testResults: [
        {
          name: '/repo/src/a.test.ts',
          status: 'failed',
          message: '',
          assertionResults: [
            { fullName: 'a > passes', status: 'passed' },
            { fullName: 'a > fails', status: 'failed' },
          ],
        },
        {
          name: '/repo/src/b.test.ts',
          status: 'failed',
          message: 'Cannot find module x\nat b.ts:1',
          assertionResults: [],
        },
      ],
    };
    expect(failingTests(report, root)).toEqual([
      { file: 'src/a.test.ts', name: 'a > fails' },
      { file: 'src/b.test.ts', name: '(suite did not load) Cannot find module x' },
    ]);
  });
});
