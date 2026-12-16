import { describe, expect, it } from 'vitest';
import {
  buildBaseline,
  compareEffectCounts,
  countEffects,
  effectCounts,
  updateEffectBaseline,
} from './effectBudget.mjs';

describe('countEffects', () => {
  it('counts call sites, including namespaced and split calls', () => {
    const source = [
      'useEffect(() => {}, []);',
      'React.useEffect(() => {}, []);',
      'useEffect(',
      '  () => {}',
      ');',
    ].join('\n');
    expect(countEffects(source)).toBe(3);
  });

  it('ignores imports and longer identifiers that merely contain the name', () => {
    const source = [
      "import { useEffect } from 'react';",
      'myuseEffect(() => {});',
      'useEffectful(() => {});',
    ].join('\n');
    expect(countEffects(source)).toBe(0);
  });

  it('ignores mentions in comments and string or template text', () => {
    const source = [
      '// useEffect(() => {});',
      '/* useEffect(() => {}); */',
      "const a = 'useEffect('; ",
      'const b = "useEffect("; ',
      'const c = `useEffect(`; ',
      'useEffect(() => {}, []);',
    ].join('\n');
    expect(countEffects(source)).toBe(1);
  });

  it('counts a call inside a template interpolation', () => {
    const source = 'const c = `${useEffect(() => {}, [])}`;';
    expect(countEffects(source)).toBe(1);
  });
});

describe('effectCounts', () => {
  it('counts per file and omits files without effects', () => {
    const files = {
      'src/a.ts': 'useEffect(() => {}); useEffect(() => {});',
      'src/b.ts': 'export const b = 1;',
      'src/c.ts': 'useEffect(() => {});',
    };
    expect(effectCounts(Object.keys(files), (file) => files[file])).toEqual({
      'src/a.ts': 2,
      'src/c.ts': 1,
    });
  });
});

describe('compareEffectCounts', () => {
  const baseline = { 'src/a.ts': 2, 'src/b.ts': 1 };

  it('passes when counts fall or stay the same', () => {
    expect(compareEffectCounts({ 'src/a.ts': 1, 'src/b.ts': 1 }, baseline)).toEqual([]);
    expect(compareEffectCounts({}, baseline)).toEqual([]);
  });

  it('names a file whose count rose above its baseline', () => {
    const problems = compareEffectCounts({ 'src/a.ts': 3 }, baseline);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('src/a.ts useEffect calls rose from 2 to 3');
  });

  it('flags a new file with no baseline entry', () => {
    const problems = compareEffectCounts({ 'src/new.ts': 1 }, baseline);
    expect(problems[0]).toContain('src/new.ts is new to the effect baseline with 1');
    expect(problems[0]).toContain('--update-effect-budget');
  });

  it('flags an invalid baseline entry instead of ignoring it', () => {
    const problems = compareEffectCounts({ 'src/a.ts': 1 }, { 'src/a.ts': 'many' });
    expect(problems[0]).toContain('src/a.ts has an invalid effect baseline entry');
  });
});

describe('updateEffectBaseline', () => {
  it('baselines new files at their first count and flags new and raised files', () => {
    const { next, flagged } = updateEffectBaseline(
      { 'src/b.ts': 1, 'src/a.ts': 3, 'src/new.ts': 2 },
      { 'src/a.ts': 2, 'src/b.ts': 4 }
    );
    expect(next).toEqual({ 'src/a.ts': 3, 'src/b.ts': 1, 'src/new.ts': 2 });
    expect(flagged).toEqual(['raised: src/a.ts 2 -> 3', 'new: src/new.ts (2 useEffect call(s))']);
  });

  it('drops zero counts and does not flag decreases', () => {
    const { next, flagged } = updateEffectBaseline(
      { 'src/a.ts': 0, 'src/b.ts': 1 },
      { 'src/a.ts': 2, 'src/b.ts': 1 }
    );
    expect(next).toEqual({ 'src/b.ts': 1 });
    expect(flagged).toEqual([]);
  });
});

describe('buildBaseline', () => {
  it('sorts files and drops zero counts', () => {
    expect(buildBaseline({ 'src/z.ts': 1, 'src/a.ts': 0, 'src/m.ts': 2 })).toEqual({
      'src/m.ts': 2,
      'src/z.ts': 1,
    });
    expect(Object.keys(buildBaseline({ 'src/z.ts': 1, 'src/m.ts': 2 }))).toEqual([
      'src/m.ts',
      'src/z.ts',
    ]);
  });
});
