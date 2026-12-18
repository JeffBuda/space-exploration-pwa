import { describe, expect, it } from 'vitest';
import { decodeStrict } from './strings';

/** The plain value of a body, or null when it does not decode: the shape the charter asserts on. */
const decodeStringBody = (body: string): string | null => {
  const decoded = decodeStrict(body);
  return decoded.kind === 'ok' ? decoded.value : null;
};

describe('decodeStringBody: CPython escape rules for plain strings (PB-040)', () => {
  it.each([
    ['\\\\', '\\'],
    ["\\'", "'"],
    ['\\"', '"'],
    ['\\a', '\u0007'],
    ['\\b', '\b'],
    ['\\f', '\f'],
    ['\\n', '\n'],
    ['\\r', '\r'],
    ['\\t', '\t'],
    ['\\v', '\v'],
  ])('decodes the escape %j to the character it names', (escape, value) => {
    expect(decodeStringBody(escape)).toBe(value);
  });

  it('decodes \\x41, \\u00e9 and \\U0001F600 to their code points', () => {
    expect(decodeStringBody('\\x41')).toBe('A');
    expect(decodeStringBody('\\u00e9')).toBe('é');
    expect(decodeStringBody('\\U0001F600')).toBe('😀');
  });

  it('decodes octal escapes of one to three digits, taking at most three digits', () => {
    expect(decodeStringBody('\\101')).toBe('A');
    expect(decodeStringBody('\\0')).toBe('\u0000');
    expect(decodeStringBody('\\1234')).toBe('S4');
  });

  it('keeps the backslash of an unknown escape, as CPython does', () => {
    expect(decodeStringBody('\\d')).toBe('\\d');
  });

  it('returns null for \\N{name}, which PyBot does not decode, so the grammar can name it', () => {
    expect(decodeStringBody('\\N{DASH}')).toBeNull();
  });

  it('passes plain text and non-ASCII through unchanged', () => {
    expect(decodeStringBody('héllo "wörld"')).toBe('héllo "wörld"');
  });
});
