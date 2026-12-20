import { describe, expect, it } from 'vitest';
import { assertOnlyDiagnostic, positionOf } from '../../../tests/pybot/support/checkAssert';
import refusalMessages from '../../../tests/pybot/golden/refusal_messages.json';

/**
 * One row per message a player can see from Check (LANGUAGE.md). Each row pins the code, the position
 * (line and column of the marker), the ladder pointer and the exact plain-English text, and asserts that
 * the script produces that one diagnostic and nothing else.
 *
 * The literal rows are data in tests/pybot/golden/refusal_messages.json. Only the rows whose input is generated
 * (a script over 32 KB, over 2,000 lines, or nested past a limit) stay here, because a file of near-identical
 * object literals is duplicated code.
 */
interface MessageCase {
  readonly name: string;
  readonly source: string;
  readonly code: string;
  readonly at: string | { readonly line: number; readonly col: number };
  readonly ladder: string | null;
  readonly message: string;
}

const inMain = (body: string) => `def main():\n    ${body}\n`;

const GENERATED_LIMIT_CASES: readonly MessageCase[] = [
  {
    name: 'a script over 32 KB (LANGUAGE.md section 1, PB-142)',
    source: `# ${'a'.repeat(32 * 1024)}\n`,
    code: 'too_large',
    at: { line: 1, col: 32769 },
    ladder: null,
    message: 'This script is over 32 KB. Make it shorter.',
  },
  {
    name: 'a script over 2,000 lines (PB-142)',
    source: Array.from({ length: 2001 }, () => 'x = 1').join('\n'),
    code: 'too_many_lines',
    at: { line: 2001, col: 1 },
    ladder: null,
    message: 'This script is over 2,000 lines. Make it shorter.',
  },
  {
    name: 'a line over 200 characters (PB-142)',
    source: `x = ${'1'.repeat(200)}\n`,
    code: 'line_too_long',
    at: { line: 1, col: 1 },
    ladder: null,
    message: 'This line is over 200 characters. Break it into shorter lines.',
  },
  {
    name: 'brackets nested deeper than 32 levels (SPEC section 1)',
    source: `x = ${'('.repeat(33)}1${')'.repeat(33)}\n`,
    code: 'nesting',
    at: { line: 1, col: 37 },
    ladder: null,
    message:
      'Brackets are nested more than 32 levels deep. Split the expression into smaller steps.',
  },
  {
    name: 'blocks nested deeper than 16 levels (SPEC section 1)',
    source: `${Array.from({ length: 17 }, (_, depth) => `${'    '.repeat(depth)}if x:\n`).join('')}${'    '.repeat(17)}pass\n`,
    code: 'block_nesting',
    at: { line: 18, col: 1 },
    ladder: null,
    message: 'Blocks are nested more than 16 levels deep. Move the inner part into its own def.',
  },
  {
    name: 'a chain of more than 64 operators (PB-053)',
    source: `x = ${Array.from({ length: 66 }, () => '1').join('+')}\n`,
    code: 'too_deep',
    at: '1+1',
    ladder: null,
    message: 'This chain of operators is longer than 64 steps. Split it into smaller steps.',
  },
];

const UNAVAILABLE_BUILTINS: readonly string[] = [
  'isinstance',
  'type',
  'getattr',
  'eval',
  'exec',
  'open',
  'input',
  '__import__',
  'globals',
  'locals',
  'vars',
  'dir',
  'id',
  'hash',
  'compile',
];

const LIMIT_ROWS: readonly MessageCase[] = [...GENERATED_LIMIT_CASES, ...refusalMessages.limits];
const UNSUPPORTED_ROWS: readonly MessageCase[] = [
  ...refusalMessages.unsupported,
  ...refusalMessages.structure,
];
const PROGRAM_SHAPE_ROWS: readonly MessageCase[] = refusalMessages.program_shape;
const IMPORT_AND_NAME_ROWS: readonly MessageCase[] = [
  ...refusalMessages.imports,
  ...refusalMessages.names,
];
const ALIASING_ROWS: readonly MessageCase[] = refusalMessages.aliasing;
const UNAVAILABLE_CASES: readonly MessageCase[] = UNAVAILABLE_BUILTINS.map((name) => ({
  name: `the unavailable builtin ${name}`,
  source: inMain(`return ${name}`),
  code: 'name.unavailable',
  at: name,
  ladder: null,
  message: `${name} is not available in PyBot v1.`,
}));

function expectMessage(row: MessageCase): void {
  const diagnostic = assertOnlyDiagnostic(row.source);
  expect(diagnostic.code).toBe(row.code);
  expect(diagnostic.message).toBe(row.message);
  expect(diagnostic.ladder).toBe(row.ladder);
  const expected = typeof row.at === 'string' ? positionOf(row.source, row.at) : row.at;
  expect({ line: diagnostic.span.line, col: diagnostic.span.col }).toEqual(expected);
}

describe('LANGUAGE.md section 1: limits and the pre-pass', () => {
  it.each(LIMIT_ROWS)('reports $name with its plain-English message', (row) => expectMessage(row));
});

describe('LANGUAGE.md section 2: constructs PyBot v1 does not run', () => {
  it.each(UNSUPPORTED_ROWS)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
});

describe('LANGUAGE.md section 2: the program shape and main (PB-133)', () => {
  it.each(PROGRAM_SHAPE_ROWS)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
});

describe('LANGUAGE.md section 4: imports, names and helpers (PB-048, PB-144)', () => {
  it.each(IMPORT_AND_NAME_ROWS)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
});

describe('LANGUAGE.md section 3: a list or dict that could be reached two ways (PB-125, PB-126)', () => {
  it.each(ALIASING_ROWS)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
});

describe('LANGUAGE.md section 5: builtins that are not available (PB-139)', () => {
  it.each(UNAVAILABLE_CASES)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
});
