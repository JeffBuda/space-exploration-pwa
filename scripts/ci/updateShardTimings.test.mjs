import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { buildTimings } from './updateShardTimings.mjs';

const ROOT = path.resolve('/repo');
const result = (file, seconds) => ({
  name: path.join(ROOT, file),
  startTime: 1_000,
  endTime: 1_000 + seconds * 1000,
});

describe('buildTimings', () => {
  const report = {
    testResults: [
      result('src/a.test.ts', 12.34),
      result('src/b.test.ts', 0.5),
      result('src/c.test.ts', 3),
      result('src/d.test.ts', 1.5),
      result('src/e.test.ts', 12.34),
    ],
  };

  it('lists only the heavy files, heaviest first and by path on a tie', () => {
    const { files } = buildTimings(report, ROOT);
    expect(Object.entries(files)).toEqual([
      ['src/a.test.ts', 12.3],
      ['src/e.test.ts', 12.3],
      ['src/c.test.ts', 3],
    ]);
  });

  it('weighs every other file at the mean of the light ones', () => {
    expect(buildTimings(report, ROOT).defaultSeconds).toBe(1);
  });

  it('never lets the default fall to zero', () => {
    const tiny = { testResults: [result('src/a.test.ts', 0.001)] };
    expect(buildTimings(tiny, ROOT).defaultSeconds).toBe(0.1);
  });

  it('falls back to one second when no file is light', () => {
    const heavy = { testResults: [result('src/a.test.ts', 9)] };
    expect(buildTimings(heavy, ROOT)).toEqual({
      defaultSeconds: 1,
      files: { 'src/a.test.ts': 9 },
    });
  });
});
