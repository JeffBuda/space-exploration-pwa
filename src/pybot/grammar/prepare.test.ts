import { describe, expect, it } from 'vitest';
import { PYBOT_LIMITS } from '../limits';
import { prepareSource } from './prepare';

const INDENT = '\u0001';
const DEDENT = '\u0002';

/** A comment line of exactly `chars` characters, so the source length is exact. */
const commentLine = (chars: number) => `#${'a'.repeat(chars - 1)}`;

function errorOf(source: string) {
  const outcome = prepareSource(source);
  expect(outcome.ok, 'expected the pre-pass to reject the source').toBe(false);
  if (outcome.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.error;
}

function textOf(source: string) {
  const outcome = prepareSource(source);
  expect(outcome.ok, 'expected the pre-pass to accept the source').toBe(true);
  if (!outcome.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.text;
}

describe('pre-pass size and line limits (PB-142)', () => {
  it('accepts exactly 32 KB of source and rejects one more character with too_large', () => {
    const exact = [...Array.from({ length: 163 }, () => commentLine(200)), '#aaaa'].join('\n');
    expect(exact.length).toBe(PYBOT_LIMITS.maxSourceChars);
    expect(prepareSource(exact).ok).toBe(true);
    expect(errorOf(`${exact}a`).code).toBe('too_large');
  });

  it('accepts 2,000 lines and rejects 2,001 with too_many_lines', () => {
    const atLimit = Array.from({ length: PYBOT_LIMITS.maxLines }, () => '').join('\n');
    expect(prepareSource(atLimit).ok).toBe(true);
    const overLimit = Array.from({ length: PYBOT_LIMITS.maxLines + 1 }, () => '').join('\n');
    expect(errorOf(overLimit).code).toBe('too_many_lines');
  });

  it('accepts a 200-character line and rejects 201 with line_too_long on that line', () => {
    expect(prepareSource(`x = 1\n${commentLine(200)}\n`).ok).toBe(true);
    const error = errorOf(`x = 1\n${commentLine(201)}\n`);
    expect(error.code).toBe('line_too_long');
    expect(error.span.line).toBe(2);
  });
});

describe('pre-pass characters (PB-052, PB-142)', () => {
  it('rejects a tab in code, in a string and in a comment with tab', () => {
    expect(errorOf('\tx = 1\n').code).toBe('tab');
    expect(errorOf('x = "a\tb"\n').code).toBe('tab');
    expect(errorOf('# a\tb\nx = 1\n').code).toBe('tab');
  });

  it('rejects control characters other than carriage return with control_character', () => {
    expect(errorOf('x = 1\u0001\n').code).toBe('control_character');
    expect(errorOf('x = 1\u007f\n').code).toBe('control_character');
  });

  it('accepts carriage-return line endings (CRLF and lone CR) as line breaks', () => {
    expect(prepareSource('x = 1\r\ny = 2\r\n').ok).toBe(true);
    expect(prepareSource('x = 1\ry = 2\n').ok).toBe(true);
  });

  it('rejects non-ASCII in code but accepts it inside strings and comments', () => {
    expect(errorOf('x = é\n').code).toBe('non_ascii');
    expect(prepareSource('x = "é"\n').ok).toBe(true);
    expect(prepareSource('# é ü\nx = 1\n').ok).toBe(true);
  });
});

describe('pre-pass nesting limits fail fast (PB-142, SAFETY parser bombs)', () => {
  it('accepts 32 nested brackets and rejects 33 with nesting', () => {
    const open = (n: number) => `x = ${'['.repeat(n)}1${']'.repeat(n)}\n`;
    expect(prepareSource(open(PYBOT_LIMITS.maxBracketDepth)).ok).toBe(true);
    expect(errorOf(open(PYBOT_LIMITS.maxBracketDepth + 1)).code).toBe('nesting');
  });

  it('fails 10,000 open parentheses with nesting on line 1, before any other rule', () => {
    const error = errorOf(`${'('.repeat(10_000)}\n`);
    expect(error.code).toBe('nesting');
    expect(error.span.line).toBe(1);
  });

  it('accepts 16 block levels and rejects 17 with block_nesting', () => {
    const nested = (levels: number) =>
      [
        ...Array.from({ length: levels }, (_, depth) => `${' '.repeat(4 * depth)}if x:`),
        `${' '.repeat(4 * levels)}pass`,
      ].join('\n') + '\n';
    expect(prepareSource(nested(PYBOT_LIMITS.maxBlockDepth)).ok).toBe(true);
    expect(errorOf(nested(PYBOT_LIMITS.maxBlockDepth + 1)).code).toBe('block_nesting');
  });

  it('accepts 32 right-nested tokens on one logical line and rejects 33 with too_deep', () => {
    const powers = (n: number) => `x = x${' ** x'.repeat(n)}\n`;
    expect(prepareSource(powers(PYBOT_LIMITS.maxRightNestedTokens)).ok).toBe(true);
    expect(errorOf(powers(PYBOT_LIMITS.maxRightNestedTokens + 1)).code).toBe('too_deep');
  });

  it('counts lambda, yield, await and else toward the same right-nested limit as **', () => {
    const cycle: readonly string[] = ['lambda', 'yield', 'await', 'else'];
    const words = (n: number) =>
      `x = x${Array.from({ length: n }, (_, i) => ` ${cycle[i % cycle.length]}`).join('')}\n`;
    expect(prepareSource(words(PYBOT_LIMITS.maxRightNestedTokens)).ok).toBe(true);
    expect(errorOf(words(PYBOT_LIMITS.maxRightNestedTokens + 1)).code).toBe('too_deep');
  });

  it('counts right-nested tokens per logical line, not per source', () => {
    const line = `x = x${' ** x'.repeat(20)}\n`;
    expect(prepareSource(line + line).ok).toBe(true);
  });
});

describe('pre-pass structure (SPEC §1, LANGUAGE §1)', () => {
  it('rejects a backslash continuation with the named construct backslash_continuation', () => {
    const error = errorOf('x = 1 + \\\n    2\n');
    expect(error.code).toBe('unsupported');
    expect(error.construct).toBe('backslash_continuation');
  });

  it('rejects a dedent to a level that is not on the stack with unindent_mismatch on that line', () => {
    const error = errorOf('if a:\n        x = 1\n    y = 2\n');
    expect(error.code).toBe('unindent_mismatch');
    expect(error.span.line).toBe(3);
  });

  it('writes INDENT for each block that opens and DEDENT for each block that closes', () => {
    expect(textOf('if a:\n    x = 1\n')).toBe(`if a:\n${INDENT}    x = 1\n${DEDENT}`);
  });

  it('closes every open block at end of input', () => {
    const text = textOf('if a:\n    if b:\n        x = 1\n');
    expect(text.endsWith(DEDENT.repeat(2))).toBe(true);
  });

  it('ignores blank and comment-only lines when measuring indentation', () => {
    expect(textOf('if a:\n\n    # note\n    x = 1\n')).toBe(
      `if a:\n\n${' '.repeat(10)}\n${INDENT}    x = 1\n${DEDENT}`
    );
  });

  it('appends the newline that ends the last line when the source does not have one', () => {
    expect(textOf('x = 1')).toBe('x = 1\n');
  });
});

describe('pre-pass text transform keeps every position (PB-040 offsets)', () => {
  it('blanks a trailing comment to spaces of the same width', () => {
    const source = 'x = 1  # note\n';
    const text = textOf(source);
    expect(text).toBe(`x = 1${' '.repeat(8)}\n`);
    expect(text.length).toBe(source.length);
  });

  it('turns newlines inside brackets into spaces and keeps the newline that ends the logical line', () => {
    expect(textOf('x = [\n  1,\n]\n')).toBe('x = [   1, ]\n');
  });

  it('keeps a hash or bracket inside a string as string text, not as a comment or structure', () => {
    expect(textOf('x = "# ("\n')).toBe('x = "# ("\n');
  });

  it('maps every offset of the transformed text back to the same character of the source', () => {
    const source = 'if a:  # c\n    x = [\n        1]\n    y = "([" + "a"\n';
    const outcome = prepareSource(source);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) {
      throw new Error('unreachable: the assertion above failed');
    }
    const mapped = outcome.text
      .split('')
      .flatMap((char, offset) =>
        char === INDENT || char === DEDENT ? [] : [{ char, back: outcome.toSource(offset) }]
      );
    expect(mapped.every(({ back }) => back >= 0 && back < source.length)).toBe(true);
    expect(mapped.slice(1).every(({ back }, index) => back > (mapped[index]?.back ?? -1))).toBe(
      true
    );
    expect(mapped.every(({ char, back }) => char === ' ' || source[back] === char)).toBe(true);
  });
});
