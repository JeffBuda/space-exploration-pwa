import { describe, expect, it } from 'vitest';
import { planShards, relativeSpecPath, weightOf, type ShardTimings } from './shardPlan';

const TIMINGS: ShardTimings = {
  defaultSeconds: 1,
  files: { 'a.test.ts': 100, 'b.test.ts': 60, 'c.test.ts': 30, 'd.test.ts': 10 },
};

const loadOf = (paths: readonly string[]): number =>
  paths.reduce((sum, path) => sum + weightOf(TIMINGS, path), 0);

describe('weightOf', () => {
  it('uses the measured seconds, else the default', () => {
    expect(weightOf(TIMINGS, 'a.test.ts')).toBe(100);
    expect(weightOf(TIMINGS, 'unknown.test.ts')).toBe(1);
  });

  it('never reads an inherited key such as constructor', () => {
    expect(weightOf(TIMINGS, 'constructor')).toBe(1);
  });
});

describe('planShards', () => {
  const paths = ['d.test.ts', 'a.test.ts', 'c.test.ts', 'b.test.ts', 'e.test.ts', 'f.test.ts'];

  it('puts every file in exactly one shard', () => {
    const plan = planShards(paths, TIMINGS, 3);
    expect(plan.flat().sort()).toEqual([...paths].sort());
  });

  it('balances by seconds, not by file count', () => {
    const plan = planShards(Object.keys(TIMINGS.files), TIMINGS, 2);
    expect(plan.map(loadOf)).toEqual([100, 100]);
    expect(plan[0]).toEqual(['a.test.ts']);
  });

  it('gives the same split whatever order the files arrive in', () => {
    const forward = planShards(paths, TIMINGS, 3);
    const reversed = planShards([...paths].reverse(), TIMINGS, 3);
    expect(reversed).toEqual(forward);
  });

  it('breaks ties by path so equal weights split deterministically', () => {
    const plan = planShards(['z.test.ts', 'y.test.ts', 'x.test.ts'], TIMINGS, 3);
    expect(plan).toEqual([['x.test.ts'], ['y.test.ts'], ['z.test.ts']]);
  });

  it('plans nothing for fewer than one shard', () => {
    expect(planShards(paths, TIMINGS, 0)).toEqual([]);
  });

  it('returns empty shards when there are fewer files than shards', () => {
    expect(planShards(['a.test.ts'], TIMINGS, 3)).toEqual([['a.test.ts'], [], []]);
  });
});

describe('relativeSpecPath', () => {
  it('strips the project root', () => {
    expect(relativeSpecPath('/repo', '/repo/src/a.test.ts')).toBe('src/a.test.ts');
  });

  it('copes with a trailing slash on the root', () => {
    expect(relativeSpecPath('/repo/', '/repo/src/a.test.ts')).toBe('src/a.test.ts');
  });

  it('turns Windows separators into forward slashes', () => {
    expect(relativeSpecPath('C:\\repo', 'C:\\repo\\src\\a.test.ts')).toBe('src/a.test.ts');
  });

  it('leaves a path outside the root unchanged', () => {
    expect(relativeSpecPath('/repo', '/elsewhere/a.test.ts')).toBe('/elsewhere/a.test.ts');
  });
});
