import { describe, expect, it } from 'vitest';
import { classifyBranch, judgeScope, parseChanges, parseGates } from './pybotScopeGuard.mjs';

const diff = (added = [], removed = []) => ({ added, removed });
const APPROVED = { G1: 'approved', G2: 'approved' };
const PENDING = { G1: 'pending', G2: 'pending' };

const verdict = (branch, files, sharedDiffs = {}, gates = APPROVED) =>
  judgeScope({ branch, files, sharedDiffs, gates }).problems.length === 0 ? 'pass' : 'fail';

/** Each row: name, branch, changed files, shared-file diffs, gates, and the expected verdict. */
const ROWS = [
  ['other: an engine change passes', 'feat/x', ['src/engine/mining.ts'], {}, {}, 'pass'],
  ['other: a PyBot source file fails', 'feat/x', ['src/pybot/limits.ts'], {}, {}, 'fail'],
  ['other: PyBot docs fail', 'feat/x', ['docs/pybot/PLAN.md'], {}, {}, 'fail'],
  ['other: PyBot scripts fail', 'fix/x', ['scripts/pybot/sync.mjs'], {}, {}, 'fail'],
  ['other: PyBot tests fail', 'feat/x', ['tests/pybot/golden/ast.json'], {}, {}, 'fail'],
  ['other: the PyBot IDE config fails', 'feat/x', ['vite.pybot-ide.config.ts'], {}, {}, 'fail'],
  ['other: the PyBot stubs fail', 'feat/x', ['pybot-stubs/pybot/v1/commands.py'], {}, {}, 'fail'],
  ['other: the PyBot docs site source fails', 'feat/x', ['pybot-docs/index.md'], {}, {}, 'fail'],
  ['other: the PyBot docs config fails', 'feat/x', ['mkdocs.pybot.yml'], {}, {}, 'fail'],
  ['other: the PyBot docs requirements fail', 'feat/x', ['requirements-docs.txt'], {}, {}, 'fail'],
  [
    'guardrail: a PyBot stubs file fails on a guards branch',
    'guards/x',
    ['pybot-stubs/pybot/v1/commands.py'],
    {},
    {},
    'fail',
  ],
  ['other: a generic mkdocs config passes', 'feat/x', ['mkdocs.yml'], {}, {}, 'pass'],
  [
    'other: a pybot-docs-like name outside the folder passes',
    'feat/x',
    ['pybot-docs.md'],
    {},
    {},
    'pass',
  ],
  ['other: src/pybot-ide fails', 'feat/x', ['src/pybot-ide/App.tsx'], {}, {}, 'fail'],
  ['other: a plain file that says pybot passes', 'feat/x', ['src/lib/notes.ts'], {}, {}, 'pass'],
  [
    'other: a pybot script line in package.json fails',
    'feat/x',
    ['package.json'],
    { 'package.json': diff(['    "pybot:golden": "node x.mjs",']) },
    {},
    'fail',
  ],
  [
    'other: an unrelated package.json line passes',
    'feat/x',
    ['package.json'],
    { 'package.json': diff(['    "lint:fast": "eslint ."']) },
    {},
    'pass',
  ],
  [
    'other: removing a pybot line from a shared file fails',
    'feat/x',
    ['vite.config.ts'],
    { 'vite.config.ts': diff([], ['  // pybot worker']) },
    {},
    'fail',
  ],
  [
    'other: a pybot field in commands.ts fails',
    'feat/x',
    ['src/engine/commands.ts'],
    { 'src/engine/commands.ts': diff(["    pybot: 'SET_CREDITS',"]) },
    {},
    'fail',
  ],
  [
    'other: a rename out of PyBot territory fails',
    'feat/x',
    ['src/pybot/a.ts', 'src/lib/a.ts'],
    {},
    {},
    'fail',
  ],
  [
    'other: a rename into PyBot territory fails',
    'feat/x',
    ['src/lib/b.ts', 'src/pybot/b.ts'],
    {},
    {},
    'fail',
  ],
  [
    'other: guardrail files are judged by protectedConfigGuard, not here',
    'feat/x',
    ['eslint.config.js'],
    {},
    {},
    'pass',
  ],
  ['other: a workflow change passes', 'feat/x', ['.github/workflows/ci.yml'], {}, {}, 'pass'],
  ['other: an empty change passes', 'feat/x', [], {}, {}, 'pass'],

  [
    'pybot: PyBot source passes',
    'pybot/parser',
    ['src/pybot/check/check.ts', 'src/pybot/limits.ts'],
    {},
    {},
    'pass',
  ],
  [
    'pybot: PyBot docs, scripts and tests pass together',
    'pybot/docs',
    ['docs/pybot/PLAN.md', 'scripts/pybot/golden.py', 'tests/pybot/golden/ast.json'],
    {},
    {},
    'pass',
  ],
  [
    'pybot: an engine file fails',
    'pybot/mix',
    ['src/pybot/limits.ts', 'src/engine/mining.ts'],
    {},
    {},
    'fail',
  ],
  ['pybot: a minigame file fails', 'pybot/mix', ['src/minigames/mine/sim.ts'], {}, {}, 'fail'],
  ['pybot: a guardrail file fails', 'pybot/mix', ['eslint.config.js'], {}, {}, 'fail'],
  [
    'pybot: a pybot script line in package.json passes',
    'pybot/scripts',
    ['package.json'],
    { 'package.json': diff(['    "pybot:golden": "node scripts/pybot/golden.mjs",']) },
    {},
    'pass',
  ],
  [
    'pybot: an allowlisted dependency passes',
    'pybot/dep',
    ['package.json'],
    { 'package.json': diff(['    "peggy": "^4.0.2",']) },
    {},
    'pass',
  ],
  [
    'pybot: an allowlisted @codemirror dependency passes',
    'pybot/ide',
    ['package.json'],
    { 'package.json': diff(['    "@codemirror/view": "^6.0.0",']) },
    {},
    'pass',
  ],
  [
    'pybot: a dependency off the allowlist fails',
    'pybot/dep',
    ['package.json'],
    { 'package.json': diff(['    "lodash": "^4.17.21",']) },
    {},
    'fail',
  ],
  [
    'pybot: a non-pybot line in package.json fails',
    'pybot/x',
    ['package.json'],
    { 'package.json': diff(['    "lint:fast": "eslint ."']) },
    {},
    'fail',
  ],
  [
    'pybot: a pybot field line in commands.ts passes',
    'pybot/cmd',
    ['src/engine/commands.ts'],
    { 'src/engine/commands.ts': diff(["    pybot: 'SET_CREDITS',"]) },
    {},
    'pass',
  ],
  [
    'pybot: a non-pybot line in commands.ts fails',
    'pybot/cmd',
    ['src/engine/commands.ts'],
    { 'src/engine/commands.ts': diff(["    risk: 'safe',"]) },
    {},
    'fail',
  ],
  [
    'pybot: a stryker glob line that mentions pybot passes',
    'pybot/mut',
    ['stryker.config.mjs'],
    { 'stryker.config.mjs': diff(["  mutate: ['src/pybot/**'], // pybot"]) },
    {},
    'pass',
  ],
  [
    'pybot: a stryker line without pybot fails',
    'pybot/mut',
    ['stryker.config.mjs'],
    { 'stryker.config.mjs': diff(["  mutate: ['src/engine/**'],"]) },
    {},
    'fail',
  ],
  [
    'pybot: a lock entry for an allowlisted package passes',
    'pybot/dep',
    ['package-lock.json'],
    { 'package-lock.json': diff(['    "node_modules/peggy": {']) },
    {},
    'pass',
  ],
  [
    'pybot: a lock entry off the allowlist fails',
    'pybot/dep',
    ['package-lock.json'],
    { 'package-lock.json': diff(['    "node_modules/left-pad": {']) },
    {},
    'fail',
  ],
  ['pybot: a docs-only change passes', 'pybot/docs', ['docs/pybot/DECISIONS.md'], {}, {}, 'pass'],

  [
    'guardrail: lint config and rules pass',
    'lint/pybot-rules',
    ['eslint.config.js', 'eslint-rules/pybot.cjs'],
    {},
    {},
    'pass',
  ],
  [
    'guardrail: a guardrail edit with PyBot source fails',
    'lint/pybot-rules',
    ['eslint.config.js', 'src/pybot/limits.ts'],
    {},
    {},
    'fail',
  ],
  [
    'guardrail: the guard itself passes on a guards branch',
    'guards/x',
    ['scripts/guards/pybotScopeGuard.mjs', 'src/engine/mining.ts'],
    {},
    {},
    'pass',
  ],
  [
    'guardrail: PyBot docs on a guards branch fail',
    'guards/x',
    ['docs/pybot/GATES.md'],
    {},
    {},
    'fail',
  ],

  [
    'deploy: the workflow line that mentions pybot-ide passes with G1 approved',
    'pybot-deploy/ide',
    ['.github/workflows/deploy-pages.yml'],
    { '.github/workflows/deploy-pages.yml': diff(['  - name: copy pybot-ide to dist']) },
    { G1: 'approved' },
    'pass',
  ],
  [
    'deploy: a deploy line without pybot-ide fails',
    'pybot-deploy/ide',
    ['.github/workflows/deploy-pages.yml'],
    { '.github/workflows/deploy-pages.yml': diff(['  - name: build game']) },
    { G1: 'approved' },
    'fail',
  ],
  [
    'deploy: the denylist line passes with G1 approved',
    'pybot-deploy/ide',
    ['src/lib/pwaManifest.ts'],
    { 'src/lib/pwaManifest.ts': diff(["  '/pybot-ide/'"]) },
    { G1: 'approved' },
    'pass',
  ],
  [
    'deploy: a file outside the deploy set fails',
    'pybot-deploy/ide',
    ['src/engine/mining.ts'],
    {},
    { G1: 'approved' },
    'fail',
  ],
  [
    'deploy: G1 pending fails even for a valid change',
    'pybot-deploy/ide',
    ['src/lib/pwaManifest.ts'],
    { 'src/lib/pwaManifest.ts': diff(["  '/pybot-ide/'"]) },
    PENDING,
    'fail',
  ],

  [
    'integration: G2 pending fails',
    'pybot-integration/mobile',
    ['src/hooks/pybotDriver.ts'],
    {},
    PENDING,
    'fail',
  ],
  [
    'integration: G2 approved passes a glue file',
    'pybot-integration/mobile',
    ['src/hooks/pybotDriver.ts'],
    {},
    { G2: 'approved' },
    'pass',
  ],
  [
    'integration: G2 approved still fails a guardrail file',
    'pybot-integration/mobile',
    ['eslint.config.js'],
    {},
    { G2: 'approved' },
    'fail',
  ],
];

describe('pybot scope guard: the verdict for each branch kind and path set', () => {
  it.each(ROWS)('%s', (name, branch, files, sharedDiffs, gates, expected) => {
    expect(verdict(branch, files, sharedDiffs, gates)).toBe(expected);
  });
});

describe('pybot scope guard: branch kinds', () => {
  it.each([
    ['pybot/parser', 'pybot'],
    ['pybot-deploy/ide', 'deploy'],
    ['pybot-integration/mobile', 'integration'],
    ['lint/rules', 'guardrail'],
    ['guards/x', 'guardrail'],
    ['slop-guard/x', 'guardrail'],
    ['t3/pybot/s1-3-parser-sync-check', 'pybot'],
    ['t3/pybot-deploy/ide', 'deploy'],
    ['t3/lint/rules', 'guardrail'],
    ['refs/heads/t3/guards/x', 'guardrail'],
    ['t3/tweak', 'other'],
    ['t3/pybotty/x', 'other'],
    ['pybotty/x', 'other'],
    ['refs/heads/pybot/refs', 'pybot'],
  ])('%s is a %s branch', (branch, kind) => {
    expect(classifyBranch(branch)).toBe(kind);
  });
});

describe('pybot scope guard: parsing the inputs', () => {
  it('counts both paths of a rename and every changed path', () => {
    expect(parseChanges('R100\tsrc/pybot/a.ts\tsrc/lib/a.ts\nM\tpackage.json\n')).toEqual([
      'src/pybot/a.ts',
      'src/lib/a.ts',
      'package.json',
    ]);
  });

  it('reads a gate as approved only for the exact word, and anything else as pending', () => {
    const text = [
      '| G1 | approved | owner | 2026-12-20 | evidence |',
      '| G2 | Approved | | | |',
      '| G3 | approved (pending) | | | |',
    ].join('\n');
    expect(parseGates(text)).toEqual({ G1: 'approved', G2: 'pending', G3: 'pending' });
  });

  it('reports a gate missing from the base branch as pending', () => {
    const { problems } = judgeScope({
      branch: 'pybot-deploy/ide',
      files: ['src/lib/pwaManifest.ts'],
      gates: {},
    });
    expect(problems.join('\n')).toContain('G1 is not approved');
  });
});
