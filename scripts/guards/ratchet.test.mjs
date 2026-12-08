import { describe, expect, it } from 'vitest';
import { compareToBaseline, countSuppressions, totalSuppressions } from './ratchet.mjs';

describe('countSuppressions', () => {
  it('counts eslint-disable and ts suppression directives', () => {
    const source = [
      '// eslint-disable-next-line no-console -- reason',
      '// @ts-expect-error legacy',
      'const a = 1;',
    ].join('\n');
    expect(countSuppressions(source)).toMatchObject({ eslintDisable: 1, tsSuppression: 1 });
  });

  it('counts a type assertion but not as const or an import alias', () => {
    const source = [
      "import { a as b } from './a';",
      'const x = value as Foo;',
      'const y = [1] as const;',
      'export const z = value as Bar;',
    ].join('\n');
    expect(countSuppressions(source).typeAssertion).toBe(2);
  });

  it('counts a non-null assertion but not != or !==', () => {
    const source = 'const a = map.get(k)!.size;\nif (a != 1 && a !== 2) {}\nconst b = !a;';
    expect(countSuppressions(source).nonNullAssertion).toBe(1);
  });

  it('ignores exclamation marks and the word as inside strings and comments', () => {
    const source = "const s = 'Hello! it works as Intended';\n// call it as Foo!";
    expect(countSuppressions(source)).toMatchObject({ typeAssertion: 0, nonNullAssertion: 0 });
  });
});

describe('totalSuppressions', () => {
  it('adds the counts of all files', () => {
    const files = { 'a.ts': 'x as A;', 'b.ts': 'y as B; z as C;' };
    expect(totalSuppressions(Object.keys(files), (file) => files[file]).typeAssertion).toBe(3);
  });
});

describe('compareToBaseline', () => {
  const baseline = { eslintDisable: 2, tsSuppression: 0, typeAssertion: 5, nonNullAssertion: 1 };

  it('passes when nothing rose', () => {
    expect(compareToBaseline({ ...baseline, typeAssertion: 4 }, baseline)).toEqual([]);
  });

  it('names each count that rose', () => {
    const problems = compareToBaseline(
      { ...baseline, typeAssertion: 6, tsSuppression: 1 },
      baseline
    );
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('tsSuppression rose from 0 to 1');
  });
});
