import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  baseFromArgs,
  COVERAGE_GATE,
  DOCS_ONLY_GATES,
  excerptOf,
  formatLine,
  fullFromArgs,
  GATES,
  gateArgs,
  isDocsOnly,
  runLogged,
  runPool,
  selectGates,
  skipped,
  slowTestEnv,
  summarize,
} from './verify.mjs';

const guardsGate = GATES.find((gate) => gate.name === 'guards');

describe('verify gate list', () => {
  it('runs every Pre-Completion Checklist gate, with diff-coverage after the tests', () => {
    expect(GATES.map((gate) => gate.name)).toEqual([
      'test',
      'lint',
      'format',
      'typecheck',
      'knip',
      'knip:prod',
      'depcruise',
      'guards',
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
      text: 'verify PASS: 1 passed, 0 failed, 1 skipped in 12s',
    });
  });

  it('reports FAIL and the failure count when a gate failed', () => {
    const results = [
      { name: 'lint', status: 'fail' },
      { name: 'knip', status: 'pass' },
    ];
    expect(summarize(results, 90).text).toBe('verify FAIL: 1 passed, 1 failed, 0 skipped in 90s');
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
