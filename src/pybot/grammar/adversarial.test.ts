import { describe, expect, it } from 'vitest';
import { parseError } from '../../../tests/pybot/support/astAssert';
import { parseSource } from './parse';

/** Hostile programs from SAFETY.md "Parser bombs". Each must fail with its exact code (L5). */
const PARSER_BOMBS: readonly (readonly [string, string, string])[] = [
  ['10,000 open parentheses', `${'('.repeat(10_000)}\n`, 'nesting'],
  ['5,000 nested open brackets', `x = ${'['.repeat(5_000)}\n`, 'nesting'],
  ['40 KB single line of operands', `x = ${'1 '.repeat(20_000)}\n`, 'too_large'],
  ['50,000 plus operators', `x = 1${' + 1'.repeat(50_000)}\n`, 'too_large'],
  ['33 nested brackets of calls', `x = ${'f('.repeat(33)}${')'.repeat(33)}\n`, 'nesting'],
  ['40 nested dict displays', `x = ${'{1: '.repeat(40)}1${'}'.repeat(40)}\n`, 'nesting'],
  ['17 nested if blocks', nestedIfs(17), 'block_nesting'],
  ['3,000 nested if blocks', nestedIfs(3_000), 'too_large'],
  ['33 power operators in one line', `x = 2${' ** 2'.repeat(33)}\n`, 'too_deep'],
  ['100 unary minus signs', `x = ${'-'.repeat(100)}1\n`, 'too_deep'],
  ['a 201-character line of closing brackets', `${')'.repeat(201)}\n`, 'line_too_long'],
  ['an unterminated double-quoted string', 'x = "abc\n', 'syntax'],
  ['an unterminated single-quoted string on line 2', "x = 1\ny = 'abc\n", 'syntax'],
  ['a NUL byte in code', 'x = 1\u0000\n', 'control_character'],
  ['a tab that would hide a block', 'if a:\n\tx = 1\n', 'tab'],
];

function nestedIfs(levels: number) {
  const lines = Array.from({ length: levels }, (_, depth) => `${' '.repeat(4 * depth)}if x:`);
  return [...lines, `${' '.repeat(4 * levels)}pass`].join('\n') + '\n';
}

describe('hostile programs fail with their exact code and never reach the grammar (L5, SAFETY)', () => {
  it.each(PARSER_BOMBS)('%s fails with %s', (_name, source, code) => {
    expect(parseError(parseSource(source)).code).toBe(code);
  });

  it('a source of 10,000 open parentheses reports the 33rd bracket, the first one past the limit', () => {
    const error = parseError(parseSource(`${'('.repeat(10_000)}\n`));
    expect(error.code).toBe('nesting');
    expect(error.span.line).toBe(1);
    expect(error.span.col).toBe(33);
  });

  it('a block that never closes still ends with a clear error, not an endless parse', () => {
    const error = parseError(parseSource(`if a:\n    x = (\n`));
    expect(error.code).toBe('syntax');
  });
});
