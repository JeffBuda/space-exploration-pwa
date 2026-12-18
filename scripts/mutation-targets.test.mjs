import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import strykerConfig from '../stryker.config.mjs';
import {
  buildMatrix,
  findDirectTests,
  globToRegExp,
  hashTarget,
  isMutationTarget,
  listFiles,
  matrixTargets,
  selectTargets,
  shardName,
  splitRanges,
} from './mutation-targets.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PATTERNS = strykerConfig.mutate;

const tempRoots = [];
function fixture(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'mutation-targets-'));
  tempRoots.push(root);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}
afterEach(() => {
  for (const root of tempRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('globToRegExp', () => {
  it('lets ** cross directories but * stay inside one', () => {
    expect(globToRegExp('src/engine/**/*.ts').test('src/engine/a.ts')).toBe(true);
    expect(globToRegExp('src/engine/**/*.ts').test('src/engine/x/y/a.ts')).toBe(true);
    expect(globToRegExp('src/engine/*.ts').test('src/engine/x/a.ts')).toBe(false);
    expect(globToRegExp('a?.ts').test('ab.ts')).toBe(true);
    expect(globToRegExp('a.ts').test('aXts')).toBe(false);
    expect(globToRegExp('src/**').test('src/deep/file.ts')).toBe(true);
  });
});

describe('isMutationTarget / selectTargets (stryker.config.mjs patterns)', () => {
  it('keeps engine sources and drops tests, type-only and contract files', () => {
    expect(isMutationTarget('src/engine/mining.ts', PATTERNS)).toBe(true);
    expect(isMutationTarget('src\\engine\\pirates.ts', PATTERNS)).toBe(true);
    expect(isMutationTarget('src/engine/mining.test.ts', PATTERNS)).toBe(false);
    expect(isMutationTarget('src/engine/probe.types.ts', PATTERNS)).toBe(false);
    expect(isMutationTarget('src/engine/gameStateMachine.contracts.ts', PATTERNS)).toBe(false);
    expect(isMutationTarget('src/components/Foo.tsx', PATTERNS)).toBe(false);
    expect(isMutationTarget('src/engine/README.md', PATTERNS)).toBe(false);
  });

  it('keeps PyBot core sources and drops its tests and generated parser', () => {
    expect(isMutationTarget('src/pybot/vm/meter.ts', PATTERNS)).toBe(true);
    expect(isMutationTarget('src/pybot/check/check.ts', PATTERNS)).toBe(true);
    expect(isMutationTarget('src/pybot/check/check.test.ts', PATTERNS)).toBe(false);
    expect(isMutationTarget('src/pybot/grammar/parser.generated.ts', PATTERNS)).toBe(false);
    expect(isMutationTarget('src/pybot-ide/Probe.tsx', PATTERNS)).toBe(false);
  });

  it('sorts and de-duplicates', () => {
    const files = ['src/engine/pirates.ts', './src/engine/mining.ts', 'src/engine/pirates.ts'];
    expect(selectTargets(files, PATTERNS)).toEqual([
      'src/engine/mining.ts',
      'src/engine/pirates.ts',
    ]);
  });

  it('matches every real engine source the config would mutate', () => {
    const all = listFiles(REPO_ROOT, 'src/engine', (file) => file.endsWith('.ts'));
    const targets = selectTargets(all, PATTERNS);
    expect(targets).toContain('src/engine/mining.ts');
    expect(targets).toContain('src/engine/gameStateMachine.ts');
    expect(targets.some((file) => /\.(test|types|contracts)\.ts$/.test(file))).toBe(false);
  });
});

describe('matrixTargets', () => {
  it('lists engine and PyBot core targets, skipping a root that does not exist', () => {
    const root = fixture({
      'src/engine/mining.ts': 'export const a = 1;\n',
      'src/engine/mining.test.ts': 'export const t = 1;\n',
      'src/pybot/vm/meter.ts': 'export const b = 2;\n',
      'src/pybot/vm/meter.test.ts': 'export const u = 2;\n',
    });
    expect(matrixTargets(root, PATTERNS)).toEqual([
      { file: 'src/engine/mining.ts', lines: 1 },
      { file: 'src/pybot/vm/meter.ts', lines: 1 },
    ]);
  });

  it('returns no PyBot targets while src/pybot does not exist', () => {
    const root = fixture({ 'src/engine/mining.ts': 'export const a = 1;\n' });
    expect(matrixTargets(root, PATTERNS).map((target) => target.file)).toEqual([
      'src/engine/mining.ts',
    ]);
  });
});

describe('shardName / splitRanges / buildMatrix', () => {
  const small = (file) => ({ file, lines: 100 });

  it('derives unique artifact-safe names, flattening sub-directories', () => {
    expect(shardName('src/engine/mining.ts')).toBe('mining');
    expect(shardName('src/engine/sub/mining.ts')).toBe('sub__mining');
    expect(shardName('src/pybot/vm/meter.ts')).toBe('pybot__vm__meter');
  });

  it('splits only files over the line budget, into equal contiguous ranges', () => {
    expect(splitRanges(600)).toEqual([{ start: 1, end: 600 }]);
    expect(splitRanges(953)).toEqual([
      { start: 1, end: 477 },
      { start: 478, end: 953 },
    ]);
    expect(splitRanges(1500, 500)).toEqual([
      { start: 1, end: 500 },
      { start: 501, end: 1000 },
      { start: 1001, end: 1500 },
    ]);
    expect(splitRanges(0)).toEqual([{ start: 1, end: 0 }]);
  });

  it('builds one shard per small target and one per range for large ones', () => {
    const matrix = buildMatrix([
      small('src/engine/mining.ts'),
      { file: 'src/engine/big.ts', lines: 700 },
    ]);
    expect(matrix.include).toEqual([
      {
        name: 'mining',
        base: 'mining',
        file: 'src/engine/mining.ts',
        mutate: 'src/engine/mining.ts',
      },
      {
        name: 'big.part1of2',
        base: 'big',
        file: 'src/engine/big.ts',
        mutate: 'src/engine/big.ts:1-350',
      },
      {
        name: 'big.part2of2',
        base: 'big',
        file: 'src/engine/big.ts',
        mutate: 'src/engine/big.ts:351-700',
      },
    ]);
  });

  it('selects shards by shard name or by file name', () => {
    const targets = [small('src/engine/mining.ts'), { file: 'src/engine/big.ts', lines: 700 }];
    expect(buildMatrix(targets, ['mining']).include.map((s) => s.name)).toEqual(['mining']);
    expect(buildMatrix(targets, ['big']).include.map((s) => s.name)).toEqual([
      'big.part1of2',
      'big.part2of2',
    ]);
    expect(buildMatrix(targets, ['big.part2of2']).include).toHaveLength(1);
  });

  it('rejects unknown shard names instead of silently running nothing', () => {
    expect(() => buildMatrix([small('src/engine/mining.ts')], ['nope'])).toThrow(/Unknown shard/);
  });
});

describe('findDirectTests / hashTarget', () => {
  const files = {
    'src/engine/a.ts': 'export const a = 1;',
    'src/engine/a.test.ts': "import { a } from './a';",
    'src/engine/other.test.ts': "import { a } from './a.ts'; // alias-free relative import",
    'src/engine/b.test.ts': "import { b } from './b';",
    'src/components/x.test.tsx': "import { a } from '@/engine/a';",
    'src/components/y.test.tsx': "vi.mock('../engine/a', () => ({}));",
    'src/engine/lazy.test.ts': "const m = await import('./a');",
    'src/engine/notes.ts': "export const note = 'from ./a';",
  };

  it('finds tests importing the target through relative, alias, mock and dynamic imports', () => {
    const root = fixture(files);
    expect(findDirectTests(root, 'src/engine/a.ts')).toEqual([
      'src/components/x.test.tsx',
      'src/components/y.test.tsx',
      'src/engine/a.test.ts',
      'src/engine/lazy.test.ts',
      'src/engine/other.test.ts',
    ]);
  });

  it('hashes the target plus its direct tests and nothing else', () => {
    const root = fixture(files);
    const before = hashTarget(root, 'src/engine/a.ts');
    expect(before).toMatch(/^[0-9a-f]{64}$/);
    expect(hashTarget(root, 'src/engine/a.ts')).toBe(before);

    writeFileSync(path.join(root, 'src/engine/b.test.ts'), "import { b } from './b'; // edited");
    expect(hashTarget(root, 'src/engine/a.ts')).toBe(before);

    writeFileSync(path.join(root, 'src/engine/a.test.ts'), "import { a } from './a'; // edited");
    expect(hashTarget(root, 'src/engine/a.ts')).not.toBe(before);
  });
});

describe('CLI', () => {
  const run = (...args) =>
    execFileSync('node', [path.join(REPO_ROOT, 'scripts/mutation-targets.mjs'), ...args], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();

  it('prints a matrix, optionally restricted with --only', () => {
    const matrix = JSON.parse(run('matrix', '--only', 'mining'));
    expect(matrix.include).toEqual([
      {
        name: 'mining',
        base: 'mining',
        file: 'src/engine/mining.ts',
        mutate: 'src/engine/mining.ts',
      },
    ]);
    const all = JSON.parse(run('matrix')).include;
    expect(all.length).toBeGreaterThan(5);
    // Every engine file is now under MAX_SHARD_LINES, so each is a single shard.
    expect(all.filter((shard) => shard.base === 'universeGenerator')).toHaveLength(1);
  });

  it('filters an explicit --files list through the config patterns', () => {
    expect(
      run('changed', '--files', 'src/engine/mining.ts,src/engine/mining.test.ts,README.md')
    ).toBe('src/engine/mining.ts');
    expect(run('changed', '--files', 'README.md')).toBe('');
  });

  it('prints the cache hash of a target and fails on unknown commands', () => {
    expect(run('hash', 'src/engine/mining.ts')).toMatch(/^[0-9a-f]{64}$/);
    expect(() => run('nope')).toThrow();
  });
});
