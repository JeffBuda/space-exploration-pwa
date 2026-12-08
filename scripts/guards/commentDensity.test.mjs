import { describe, expect, it } from 'vitest';
import { analyzeComments, checkSource } from './commentDensity.mjs';

describe('analyzeComments', () => {
  it('counts line, block and doc comment lines apart from code', () => {
    const source = ['// why', '/**', ' * unit is seconds', ' */', 'export const a = 1;'].join('\n');
    expect(analyzeComments(source)).toMatchObject({ commentLines: 4, codeLines: 1 });
  });

  it('does not count tool directives as comments', () => {
    const source = '// eslint-disable-next-line no-console -- reason\nconsole.log(1);';
    expect(analyzeComments(source)).toMatchObject({ commentLines: 0, codeLines: 1 });
  });

  it('flags debt markers', () => {
    expect(analyzeComments('// TODO later\nconst a = 1;').findings[0]).toContain('debt marker');
  });

  it('flags a comment that tells history', () => {
    expect(analyzeComments('// now uses the cache\nconst a = 1;').findings[0]).toContain('history');
    expect(analyzeComments('// fixed the bug\nconst a = 1;').findings).toHaveLength(1);
  });
});

describe('checkSource', () => {
  const code = Array.from({ length: 30 }, (_, index) => `export const v${index} = ${index};`);

  it('passes a file with few comments', () => {
    expect(checkSource(['// units are seconds', ...code].join('\n'))).toEqual([]);
  });

  it('fails a file where comments dominate', () => {
    const comments = Array.from({ length: 10 }, (_, index) => `// note ${index}`);
    expect(checkSource([...comments, ...code].join('\n'))[0]).toContain('comment share');
  });

  it('allows a small file under the minimum number of comment lines', () => {
    expect(checkSource('// a\n// b\nexport const a = 1;')).toEqual([]);
  });
});
