import { describe, expect, it } from 'vitest';
import { isTestFile, toLf } from './shared.mjs';

describe('helpers', () => {
  it('recognises test files', () => {
    expect(isTestFile('src/a.test.ts')).toBe(true);
    expect(isTestFile('scripts/a.test.mjs')).toBe(true);
    expect(isTestFile('src/a.ts')).toBe(false);
  });

  it('converts CRLF to LF', () => {
    expect(toLf('a\r\nb')).toBe('a\nb');
  });
});
