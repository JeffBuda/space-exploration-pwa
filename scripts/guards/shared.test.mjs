import { describe, expect, it } from 'vitest';
import { globToRegExp, isTestFile, matchesAny, toLf } from './shared.mjs';

describe('globToRegExp', () => {
  it('matches a double star across folders', () => {
    expect(globToRegExp('docs/starbot/**').test('docs/starbot/handoff/W1.md')).toBe(true);
  });

  it('keeps a single star inside one folder', () => {
    expect(globToRegExp('src/engine/tapCombo*.ts').test('src/engine/tapCombo.test.ts')).toBe(true);
    expect(globToRegExp('src/engine/*.ts').test('src/engine/sub/a.ts')).toBe(false);
  });

  it('treats a dot as a literal dot', () => {
    expect(globToRegExp('eslint.config.js').test('eslintXconfig.js')).toBe(false);
  });

  it('lets a leading double-star folder match zero folders', () => {
    expect(globToRegExp('**/a.ts').test('a.ts')).toBe(true);
  });
});

describe('helpers', () => {
  it('matchesAny finds one matching glob', () => {
    expect(matchesAny('a/b.ts', ['x/**', 'a/*.ts'])).toBe(true);
    expect(matchesAny('c/b.ts', ['x/**', 'a/*.ts'])).toBe(false);
  });

  it('recognises test files', () => {
    expect(isTestFile('src/a.test.ts')).toBe(true);
    expect(isTestFile('scripts/a.test.mjs')).toBe(true);
    expect(isTestFile('src/a.ts')).toBe(false);
  });

  it('converts CRLF to LF', () => {
    expect(toLf('a\r\nb')).toBe('a\nb');
  });
});
