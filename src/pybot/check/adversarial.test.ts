import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertOnlyDiagnostic,
  assertRejected,
} from '../../../tests/pybot/support/checkAssert';

/**
 * Charter (L5, PB-142, PB-053): hostile scripts get an exact outcome. Nesting bombs stop at the parser with a
 * named limit. A script at the size limits is still checked in full. Many diagnostics are all reported, in
 * order, without a stack overflow. Deep but legal chains are accepted.
 */

describe('hostile nesting stops at the named limit', () => {
  it('stops 10,000 open brackets at the bracket limit, on line 1, column 33', () => {
    const diagnostic = assertOnlyDiagnostic('('.repeat(10_000));
    expect(diagnostic.code).toBe('nesting');
    expect({ line: diagnostic.span.line, col: diagnostic.span.col }).toEqual({ line: 1, col: 33 });
  });

  it('stops a lambda chain deeper than the right-nesting limit with the too-deep message', () => {
    const chain = `${'lambda: '.repeat(40)}1`;
    const diagnostic = assertOnlyDiagnostic(`def main():\n    f = ${chain}\n`);
    expect(diagnostic.code).toBe('too_deep');
  });

  it('stops a block nested 17 levels deep at the block limit', () => {
    const blocks = Array.from({ length: 17 }, (_, depth) => `${'    '.repeat(depth)}if x:\n`).join(
      ''
    );
    const diagnostic = assertOnlyDiagnostic(`${blocks}${'    '.repeat(17)}pass\n`);
    expect(diagnostic.code).toBe('block_nesting');
  });
});

describe('the chain and right-nesting limits (PB-053)', () => {
  it('accepts a sum of 64 terms, the longest left-nested chain the limit allows', () => {
    assertAccepted(`def main():\n    return ${Array.from({ length: 64 }, () => '1').join('+')}\n`);
  });

  it('refuses sixty nots in a row as too_deep, because unary chains count as right-nested tokens', () => {
    expect(assertOnlyDiagnostic(`def main():\n    return ${'not '.repeat(60)}True\n`).code).toBe(
      'too_deep'
    );
  });

  it('refuses three hundred unary minuses as too_deep', () => {
    expect(assertOnlyDiagnostic(`def main():\n    return ${'- '.repeat(300)}1\n`).code).toBe(
      'too_deep'
    );
  });
});

describe('a script at the size limits is checked in full', () => {
  it('reports each of 1,998 unsupported f-strings in a def at the line limit, in source order, with no stack overflow', () => {
    const lines = Array.from({ length: 1998 }, () => '    f"x"').join('\n');
    const diagnostics = assertRejected(`def main():\n${lines}\n`);
    expect(diagnostics).toHaveLength(1998);
    expect(diagnostics.every((item) => item.code === 'unsupported.f_string')).toBe(true);
    expect(diagnostics[0]?.span.line).toBe(2);
    expect(diagnostics[1997]?.span.line).toBe(1999);
  });

  it('reports a thousand undefined names, one per line, in order', () => {
    const lines = Array.from({ length: 1000 }, () => '    a = q').join('\n');
    const diagnostics = assertRejected(`def main():\n${lines}\n`);
    expect(diagnostics).toHaveLength(1000);
    expect(diagnostics.every((item) => item.code === 'name.undefined')).toBe(true);
    expect(diagnostics.map((item) => item.span.line)).toEqual(
      Array.from({ length: 1000 }, (_, index) => index + 2)
    );
  });

  it('refuses a 2,001-line script with the limit message at its first line over the limit, not a per-line report', () => {
    const diagnostic = assertOnlyDiagnostic(Array.from({ length: 2001 }, () => 'x = 1').join('\n'));
    expect(diagnostic.code).toBe('too_many_lines');
    expect({ line: diagnostic.span.line, col: diagnostic.span.col }).toEqual({
      line: 2001,
      col: 1,
    });
  });
});
