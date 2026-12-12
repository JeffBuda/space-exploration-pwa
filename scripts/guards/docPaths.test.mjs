import { describe, expect, it } from 'vitest';
import { missingPaths, namedPaths, runDocPaths } from './docPaths.mjs';

describe('namedPaths', () => {
  it('reads code-quoted repo paths and skips globs, placeholders and prose', () => {
    const text = 'See `src/engine/a.ts`, `src/minigames/<game>/`, `src/**/x.ts` and src/plain.ts.';
    expect(namedPaths(text)).toEqual(['src/engine/a.ts']);
  });

  it('drops a trailing slash and punctuation', () => {
    expect(namedPaths('`src/hooks/`.')).toEqual(['src/hooks']);
  });
});

describe('missingPaths', () => {
  it('names a path that is gone and forgives a planned one', () => {
    const text = '`src/gone.ts` `src/starbot/x.ts` `src/here.ts`';
    expect(missingPaths(text, (path) => path === 'src/here.ts')).toEqual(['src/gone.ts']);
  });
});

describe('runDocPaths', () => {
  it('finds every path the guarded docs name', () => {
    expect(runDocPaths()).toEqual([]);
  });
});
