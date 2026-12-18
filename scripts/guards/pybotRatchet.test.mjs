import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GIT_EXECUTABLE } from './shared.mjs';
import { COUNTERS, pybotHits, reactCounter } from './pybotRatchetCount.mjs';
import {
  BASELINE_FILE,
  baselineProblems,
  pybotSourceFiles,
  ratchetProblems,
  readBaseBaseline,
  runPybotRatchet,
} from './pybotRatchet.mjs';

const IDE_PANEL = 'src/pybot-ide/Panel.tsx';
const FAULT = 'src/pybot/vm/fault.ts';
const RUN = 'src/pybot/vm/run.ts';
const CORE = 'src/pybot/core/value.ts';
const EFFECT = "import { useEffect } from 'react';\nuseEffect(() => {}, []);\n";
const THROW = 'export const raise = (m: string) => {\n  throw new Error(m);\n};\n';
const CANARY = fileURLToPath(
  new URL('./__fixtures__/pybot-ratchet/canary.tsx.txt', import.meta.url)
);

const entry = (count, reason = 'approved for the test') => ({ count, reason });
const baselineWith = (counter, files) => ({ ...zeroBaseline(), [counter]: files });
const zeroBaseline = () => Object.fromEntries(COUNTERS.map((counter) => [counter, {}]));

const countOf = (file, source, counter) =>
  pybotHits(file, source).filter((hit) => hit.counter === counter).length;

describe('reactCounter', () => {
  it.each([
    ['useEffect', 'useEffect'],
    ['useLayoutEffect', 'useLayoutEffect'],
    ['useInsertionEffect', 'useInsertionEffect'],
    ['useContext', 'contextOrMemo'],
    ['memo', 'contextOrMemo'],
    ['useRef', 'hookNotOnAllowlist'],
    ['useDeferredValue', 'hookNotOnAllowlist'],
    ['use', null],
    ['useState', null],
    ['useId', null],
    ['useful', null],
    ['Fragment', null],
  ])('classifies %s as %s', (name, expected) => {
    expect(reactCounter(name)).toBe(expected);
  });
});

describe('pybotHits: what the AST counts', () => {
  it.each([
    ['a call to an imported useEffect', IDE_PANEL, EFFECT, 'useEffect', 1],
    [
      'React.useEffect through a default import',
      IDE_PANEL,
      "import React from 'react';\nReact.useEffect(() => {}, []);",
      'useEffect',
      1,
    ],
    [
      'an aliased import',
      IDE_PANEL,
      "import { useEffect as ue } from 'react';\nue(() => {});",
      'useEffect',
      1,
    ],
    [
      'a namespace import member',
      IDE_PANEL,
      "import * as R from 'react';\nR.useLayoutEffect(() => {});",
      'useLayoutEffect',
      1,
    ],
    [
      'an element access by string',
      IDE_PANEL,
      "import * as R from 'react';\nR['useInsertionEffect'](() => {});",
      'useInsertionEffect',
      1,
    ],
    [
      'a require of react',
      IDE_PANEL,
      "const R = require('react');\nR.useEffect(() => {});",
      'useEffect',
      1,
    ],
    [
      'an effect held in a variable, counted on capture and on each call',
      IDE_PANEL,
      "import { useEffect } from 'react';\nconst run = useEffect;\nrun(() => {});\nrun(() => {});",
      'useEffect',
      3,
    ],
    [
      'an effect destructured from React, counted on the pull and the call',
      IDE_PANEL,
      "import React from 'react';\nconst { useEffect } = React;\nuseEffect(() => {});",
      'useEffect',
      2,
    ],
    [
      'an effect put in an object literal by shorthand',
      IDE_PANEL,
      "import { useEffect } from 'react';\nconst hooks = { useEffect };",
      'useEffect',
      1,
    ],
    [
      'an object key that only shares the hook name',
      IDE_PANEL,
      "import { useEffect } from 'react';\nconst hooks = { useEffect: 1 };",
      'useEffect',
      0,
    ],
    [
      'a hook name from a library other than React',
      IDE_PANEL,
      "import { useEffect } from './hooks';\nuseEffect(() => {});",
      'useEffect',
      0,
    ],
    [
      'comments and strings',
      IDE_PANEL,
      "// useEffect(() => {});\nconst text = 'useEffect(';",
      'useEffect',
      0,
    ],
    [
      'a ref callback',
      IDE_PANEL,
      'export const View = () => <div ref={(el) => el} />;',
      'refCallback',
      1,
    ],
    [
      'a ref held in a function reference',
      IDE_PANEL,
      'const attach = () => {};\nexport const View = () => <div ref={attach} />;',
      'refCallback',
      1,
    ],
    [
      'a ref that is a fresh useRef object',
      IDE_PANEL,
      "import { useRef } from 'react';\nexport const View = () => <div ref={useRef(null)} />;",
      'refCallback',
      0,
    ],
    [
      'a useRef call, which is off the allowlist',
      IDE_PANEL,
      "import { useRef } from 'react';\nuseRef(null);",
      'hookNotOnAllowlist',
      1,
    ],
    [
      'the allowed IDE hooks',
      IDE_PANEL,
      "import { use, useId, useReducer, useState, useSyncExternalStore } from 'react';\nuse(p);\nuseId();\nuseReducer(r, 0);\nuseState(0);\nuseSyncExternalStore(s, g);",
      'hookNotOnAllowlist',
      0,
    ],
    [
      'memo as contextOrMemo',
      IDE_PANEL,
      "import { memo } from 'react';\nexport const View = memo(Panel);",
      'contextOrMemo',
      1,
    ],
    ['a throw in the approved fault file', FAULT, THROW, 'throwSite', 1],
    [
      'a second throw in the same file',
      FAULT,
      `${THROW}export const other = () => {\n  throw new Error('b');\n};\n`,
      'throwSite',
      2,
    ],
    [
      'a try statement',
      RUN,
      'export const run = () => {\n  try {\n    return 1;\n  } catch {\n    return 0;\n  }\n};\n',
      'catchSite',
      1,
    ],
    [
      'a let declaration',
      CORE,
      'export function sum(xs: number[]) {\n  let total = 0;\n  return total + xs.length;\n}\n',
      'mutableBinding',
      1,
    ],
    [
      'a reassigned parameter',
      CORE,
      'export function bump(n: number) {\n  n = n + 1;\n  return n;\n}\n',
      'mutableBinding',
      1,
    ],
    [
      'a let plus an increment',
      CORE,
      'export function pick(xs: string[]) {\n  let i = 0;\n  i++;\n  return xs[i];\n}\n',
      'mutableBinding',
      2,
    ],
    [
      'a property assignment',
      CORE,
      'export function mark(o: { x: number }) {\n  o.x = 1;\n  return o;\n}\n',
      'mutation',
      1,
    ],
    [
      'an array push',
      CORE,
      'export function add(xs: number[]) {\n  xs.push(1);\n  return xs;\n}\n',
      'mutation',
      1,
    ],
    [
      'copying with spread is not a mutation',
      CORE,
      'export const add = (xs: readonly number[]) => [...xs, 1];\n',
      'mutation',
      0,
    ],
    [
      'Object.assign into a fresh literal is not a mutation',
      CORE,
      'export const merge = (a: object) => Object.assign({}, a);\n',
      'mutation',
      0,
    ],
    [
      'Object.assign into an existing value is a mutation',
      CORE,
      'export const merge = (a: object, b: object) => Object.assign(a, b);\n',
      'mutation',
      1,
    ],
    [
      'delete of a property',
      CORE,
      'export const drop = (o: Record<string, number>) => {\n  delete o.x;\n};\n',
      'mutation',
      1,
    ],
    [
      'Map.set',
      CORE,
      'export const put = (m: Map<string, number>) => m.set("a", 1);\n',
      'mutation',
      1,
    ],
    [
      'mutable module state',
      CORE,
      'let counter = 0;\nexport const next = () => counter;\n',
      'moduleLevelState',
      1,
    ],
    [
      'an unfrozen module object',
      CORE,
      'export const TABLE = { start: 0 };\n',
      'moduleLevelState',
      1,
    ],
    [
      'a frozen module object',
      CORE,
      'export const TABLE = Object.freeze({ start: 0 });\n',
      'moduleLevelState',
      0,
    ],
    [
      'module primitives and functions',
      CORE,
      "export const LIMIT = 5;\nexport const NAME = 'pybot';\nexport const next = (n: number) => n + 1;\n",
      'moduleLevelState',
      0,
    ],
    [
      'React hooks in a test file still count',
      'src/pybot-ide/Panel.test.tsx',
      EFFECT,
      'useEffect',
      1,
    ],
  ])('counts %s', (_name, file, source, counter, expected) => {
    expect(countOf(file, source, counter)).toBe(expected);
  });

  it('lets test files use let, mutation and throw', () => {
    const source =
      'let n = 0;\nn += 1;\nconst xs: number[] = [];\nxs.push(n);\nif (n > 5) throw new Error("x");\n';
    const counters = pybotHits('src/pybot/core/value.test.ts', source).map((hit) => hit.counter);
    expect(counters).toEqual([]);
  });

  it('reports the 1-based line of each hit', () => {
    const hits = pybotHits(IDE_PANEL, "import { useEffect } from 'react';\n\nuseEffect(() => {});");
    expect(hits).toEqual([{ counter: 'useEffect', line: 3 }]);
  });
});

describe('ratchetProblems: baseline x source x verdict', () => {
  const judge = (baseline, files) =>
    runPybotRatchet({
      base: 'origin/main',
      readBaseline: () => baseline,
      sourceFiles: () => Object.keys(files),
      readSource: (file) => files[file],
    });

  it('passes a source with nothing counted against a zero baseline', () => {
    expect(judge(zeroBaseline(), { [IDE_PANEL]: 'export const x = 1;\n' })).toEqual([]);
  });

  it('fails an effect against a zero baseline and names the line', () => {
    const problems = judge(zeroBaseline(), { [IDE_PANEL]: EFFECT });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(
      `${IDE_PANEL}: useEffect count 1 is above the baseline 0 (line 2)`
    );
  });

  it('passes one effect that the base approves', () => {
    const baseline = baselineWith('useEffect', { [IDE_PANEL]: entry(1) });
    expect(judge(baseline, { [IDE_PANEL]: EFFECT })).toEqual([]);
  });

  it('fails a second effect over the approved count', () => {
    const baseline = baselineWith('useEffect', { [IDE_PANEL]: entry(1) });
    expect(judge(baseline, { [IDE_PANEL]: EFFECT + EFFECT })).toHaveLength(1);
  });

  it('passes the approved throw in the approved file', () => {
    const baseline = baselineWith('throwSite', { [FAULT]: entry(1) });
    expect(judge(baseline, { [FAULT]: THROW })).toEqual([]);
  });

  it('fails a second throw in the approved file', () => {
    const baseline = baselineWith('throwSite', { [FAULT]: entry(1) });
    expect(judge(baseline, { [FAULT]: `${THROW}${THROW}` })).toHaveLength(1);
  });

  it('fails an approved file whose throw is moved to another path', () => {
    const baseline = baselineWith('throwSite', { [FAULT]: entry(1) });
    expect(judge(baseline, { 'src/pybot/vm/fault2.ts': THROW })).toHaveLength(1);
  });

  it('fails a baseline entry with no reason even when the count would pass', () => {
    const baseline = baselineWith('throwSite', { [FAULT]: entry(1, '') });
    const problems = judge(baseline, { [FAULT]: THROW });
    expect(problems).toEqual(['throwSite src/pybot/vm/fault.ts needs a written reason']);
  });

  it('fails a baseline count that is not a whole number, and counts the throw against zero', () => {
    const baseline = baselineWith('throwSite', { [FAULT]: { count: 1.5, reason: 'x' } });
    const problems = judge(baseline, { [FAULT]: THROW });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('needs a count that is a non-negative integer');
  });

  it('fails a counter name that is not ratcheted', () => {
    expect(judge({ lint: {} }, {})).toEqual(['lint is not a ratcheted counter']);
  });

  it('fails a baseline that is not an object', () => {
    expect(judge(null, {})).toEqual(['the baseline must be a JSON object']);
  });
});

const gitIn = (dir) => (args) =>
  execFileSync(
    GIT_EXECUTABLE,
    [
      '-c',
      'user.name=ratchet-test',
      '-c',
      'user.email=ratchet-test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    { cwd: dir, encoding: 'utf8' }
  ).trim();

const tempRepos = [];

function makeRepo() {
  const dir = mkdtempSync(path.join(tmpdir(), 'pybot-ratchet-'));
  tempRepos.push(dir);
  const run = gitIn(dir);
  run(['init', '-q']);
  return { dir, run };
}

function writeBaseline(dir, baseline) {
  const file = path.join(dir, BASELINE_FILE);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(baseline, null, 2)}\n`);
}

afterAll(() => {
  for (const dir of tempRepos) rmSync(dir, { recursive: true, force: true });
});

describe('readBaseBaseline reads the base ref, not the working tree', () => {
  it('judges a raised working-tree baseline against the committed base', () => {
    const { dir, run } = makeRepo();
    writeBaseline(dir, zeroBaseline());
    run(['add', '.']);
    run(['commit', '-q', '-m', 'base']);
    writeBaseline(dir, baselineWith('useEffect', { [IDE_PANEL]: entry(1, 'raised in the PR') }));

    expect(readBaseBaseline('HEAD', gitIn(dir))).toEqual(zeroBaseline());
    const problems = runPybotRatchet({
      base: 'HEAD',
      readBaseline: (base) => readBaseBaseline(base, gitIn(dir)),
      sourceFiles: () => [IDE_PANEL],
      readSource: () => EFFECT,
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('useEffect count 1 is above the baseline 0');
  });

  it('judges a base with no baseline file yet against zero', () => {
    const { dir, run } = makeRepo();
    writeFileSync(path.join(dir, 'README.md'), 'base\n');
    run(['add', '.']);
    run(['commit', '-q', '-m', 'base']);
    expect(readBaseBaseline('HEAD', gitIn(dir))).toEqual({});
  });

  it('fails loudly when the base ref is not available', () => {
    const { dir, run } = makeRepo();
    writeFileSync(path.join(dir, 'README.md'), 'base\n');
    run(['add', '.']);
    run(['commit', '-q', '-m', 'base']);
    expect(() => readBaseBaseline('origin/no-such-branch', gitIn(dir))).toThrow(/is not available/);
  });
});

describe('canary fixture', () => {
  const canary = () => readFileSync(CANARY, 'utf8');

  it('trips every counter', () => {
    const counters = new Set(
      pybotHits('src/pybot-ide/canary.tsx', canary()).map((hit) => hit.counter)
    );
    expect([...counters].sort()).toEqual([...COUNTERS].sort());
  });

  it('fails against a zero baseline for every counter', () => {
    const problems = runPybotRatchet({
      base: 'origin/main',
      readBaseline: () => zeroBaseline(),
      sourceFiles: () => ['src/pybot-ide/canary.tsx'],
      readSource: canary,
    });
    for (const counter of COUNTERS) {
      expect(problems.some((problem) => problem.includes(`${counter} count`))).toBe(true);
    }
  });
});

describe('the committed baseline and the PyBot sources on disk', () => {
  const committed = () => JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));

  it('is well formed and lists every counter', () => {
    expect(baselineProblems(committed())).toEqual([]);
    expect(Object.keys(committed()).sort()).toEqual([...COUNTERS].sort());
  });

  it('passes the PyBot sources on disk', () => {
    const hitsByFile = Object.fromEntries(
      pybotSourceFiles().map((file) => [file, pybotHits(file, readFileSync(file, 'utf8'))])
    );
    expect(ratchetProblems(hitsByFile, committed())).toEqual([]);
  });
});
