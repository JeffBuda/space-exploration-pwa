import { describe, expect, it } from 'vitest';
import { assertOnlyDiagnostic, positionOf } from '../../../tests/pybot/support/checkAssert';

/**
 * One row per message a player can see from Check (LANGUAGE.md). Each row pins the code, the position
 * (line and column of the marker), the ladder pointer and the exact plain-English text, and asserts that
 * the script produces that one diagnostic and nothing else.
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

const PARSE_CASES: readonly MessageCase[] = [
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
    name: 'a tab character (PB-052)',
    source: 'def main():\n\treturn 1\n',
    code: 'tab',
    at: '\t',
    ladder: null,
    message: 'Tab characters are not allowed. Use four spaces for each level of indent.',
  },
  {
    name: 'a control character outside a string',
    source: 'x = 1\u0007\n',
    code: 'control_character',
    at: '\u0007',
    ladder: null,
    message: 'This character is not allowed in a script.',
  },
  {
    name: 'a non-ASCII identifier (PB-052)',
    source: 'é = 1\n',
    code: 'non_ascii',
    at: 'é',
    ladder: null,
    message: 'Only plain ASCII characters are allowed outside strings and comments.',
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
  {
    name: 'a line that is not Python (PB-042)',
    source: 'def main():\n    x = = 1\n',
    code: 'syntax',
    at: 'x = = 1',
    ladder: null,
    message: 'This is not valid Python here. Check the spelling, brackets, colons and indentation.',
  },
];

const UNSUPPORTED_CASES: readonly MessageCase[] = [
  {
    name: 'lambda (L7)',
    source: inMain('return lambda: 1'),
    code: 'unsupported.lambda',
    at: 'lambda',
    ladder: 'L7',
    message: 'lambda is not supported yet in PyBot v1.',
  },
  {
    name: 'comprehension (L3)',
    source: inMain('return [x for x in y]'),
    code: 'unsupported.comprehension',
    at: '[x for',
    ladder: 'L3',
    message: 'Comprehensions are not supported yet in PyBot v1.',
  },
  {
    name: 'set literal',
    source: inMain('return {1, 2}'),
    code: 'unsupported.set',
    at: '{1, 2}',
    ladder: null,
    message: 'Set literals like {1, 2} are not in PyBot v1. Use a list instead.',
  },
  {
    name: 'slice (L5)',
    source: inMain('return ship[1:2]'),
    code: 'unsupported.slice',
    at: '1:2',
    ladder: 'L5',
    message: 'Slices like x[1:3] are not supported yet in PyBot v1.',
  },
  {
    name: 'keyword argument (L1)',
    source: inMain('return len(key=1)'),
    code: 'unsupported.keyword_argument',
    at: 'key=1',
    ladder: 'L1',
    message: 'Keyword arguments like key=value are not supported yet in PyBot v1.',
  },
  {
    name: 'triple-quoted string (L6)',
    source: inMain('return """a"""'),
    code: 'unsupported.triple_quoted_string',
    at: '"""a"""',
    ladder: 'L6',
    message: 'Triple-quoted strings are not supported yet in PyBot v1.',
  },
  {
    name: 'f-string (L4)',
    source: inMain('return f"a"'),
    code: 'unsupported.f_string',
    at: 'f"a"',
    ladder: 'L4',
    message: 'f-strings are not supported yet in PyBot v1.',
  },
  {
    name: 'bytes literal',
    source: inMain('return b"a"'),
    code: 'unsupported.bytes',
    at: 'b"a"',
    ladder: null,
    message: 'Bytes literals like b"x" are not in PyBot v1.',
  },
  {
    name: 'raw string',
    source: inMain('return r"a"'),
    code: 'unsupported.raw_string',
    at: 'r"a"',
    ladder: null,
    message: 'Raw strings like r"x" are not in PyBot v1.',
  },
  {
    name: 'a \\N{...} name escape',
    source: inMain('return "\\N{EM DASH}"'),
    code: 'unsupported.unicode_name_escape',
    at: '"\\N{EM DASH}"',
    ladder: null,
    message: 'The \\N{...} escape in a string is not in PyBot v1.',
  },
  {
    name: 'hexadecimal number (L6)',
    source: inMain('return 0xFF'),
    code: 'unsupported.hex_number',
    at: '0xFF',
    ladder: 'L6',
    message: 'Hexadecimal numbers like 0xFF are not supported yet in PyBot v1.',
  },
  {
    name: 'octal number (L6)',
    source: inMain('return 0o7'),
    code: 'unsupported.octal_number',
    at: '0o7',
    ladder: 'L6',
    message: 'Octal numbers like 0o7 are not supported yet in PyBot v1.',
  },
  {
    name: 'binary number (L6)',
    source: inMain('return 0b1'),
    code: 'unsupported.binary_number',
    at: '0b1',
    ladder: 'L6',
    message: 'Binary numbers like 0b1 are not supported yet in PyBot v1.',
  },
  {
    name: 'complex number',
    source: inMain('return 1j'),
    code: 'unsupported.complex_number',
    at: '1j',
    ladder: null,
    message: 'Complex numbers like 1j are not in PyBot v1.',
  },
  {
    name: 'class',
    source: 'class Ship:\n    pass\n',
    code: 'unsupported.class',
    at: 'class',
    ladder: null,
    message: 'class is not in PyBot v1. Use a def function instead.',
  },
  {
    name: 'try and except (L8)',
    source: 'def main():\n    try:\n        pass\n    except ValueError:\n        pass\n',
    code: 'unsupported.try',
    at: 'try:',
    ladder: 'L8',
    message: 'try and except are not supported yet in PyBot v1.',
  },
  {
    name: 'with',
    source: inMain('with ship:\n        pass'),
    code: 'unsupported.with',
    at: 'with ship',
    ladder: null,
    message: 'with is not in PyBot v1.',
  },
  {
    name: 'async',
    source: 'async def main():\n    pass\n',
    code: 'unsupported.async',
    at: 'async',
    ladder: null,
    message: 'async is not in PyBot v1.',
  },
  {
    name: 'global (L10)',
    source: inMain('global x'),
    code: 'unsupported.global',
    at: 'global',
    ladder: 'L10',
    message: 'global is not supported yet in PyBot v1.',
  },
  {
    name: 'nonlocal (L10)',
    source: inMain('nonlocal x'),
    code: 'unsupported.nonlocal',
    at: 'nonlocal',
    ladder: 'L10',
    message: 'nonlocal is not supported yet in PyBot v1.',
  },
  {
    name: 'del',
    source: inMain('del x'),
    code: 'unsupported.del',
    at: 'del',
    ladder: null,
    message: 'del is not in PyBot v1.',
  },
  {
    name: 'assert',
    source: inMain('assert x'),
    code: 'unsupported.assert',
    at: 'assert',
    ladder: null,
    message: 'assert is not in PyBot v1.',
  },
  {
    name: 'raise',
    source: inMain('raise x'),
    code: 'unsupported.raise',
    at: 'raise',
    ladder: null,
    message: 'raise is not in PyBot v1.',
  },
  {
    name: 'a semicolon between statements',
    source: inMain('x = 1; y = 2'),
    code: 'unsupported.semicolon',
    at: 'x = 1; y = 2',
    ladder: null,
    message: 'Put each statement on its own line. Semicolons are not in PyBot v1.',
  },
  {
    name: 'a backslash line continuation',
    source: 'def main():\n    x = 1 + \\\n        2\n',
    code: 'unsupported.backslash_continuation',
    at: '\\',
    ladder: null,
    message:
      'A backslash at the end of a line is not in PyBot v1. Put the expression in brackets instead.',
  },
  {
    name: 'yield',
    source: inMain('yield 1'),
    code: 'unsupported.yield',
    at: 'yield',
    ladder: null,
    message: 'yield is not in PyBot v1.',
  },
  {
    name: 'await',
    source: inMain('await x'),
    code: 'unsupported.await',
    at: 'await',
    ladder: null,
    message: 'await is not in PyBot v1.',
  },
  {
    name: 'the walrus operator',
    source: 'def main():\n    if (n := 1):\n        pass\n',
    code: 'unsupported.walrus',
    at: 'n := 1',
    ladder: null,
    message: 'The := operator is not in PyBot v1.',
  },
];

const STRUCTURE_CASES: readonly MessageCase[] = [
  {
    name: 'the ternary a if test else b (L2)',
    source: inMain('return 1 if x else 2'),
    code: 'unsupported.ternary',
    at: '1 if',
    ladder: 'L2',
    message: 'The form a if test else b is not supported yet in PyBot v1.',
  },
  {
    name: 'a def inside a def (L10)',
    source: 'def main():\n    def inner():\n        pass\n',
    code: 'unsupported.nested_def',
    at: 'def inner',
    ladder: 'L10',
    message: 'A def inside another def is not supported yet in PyBot v1.',
  },
  {
    name: 'a decorator',
    source: '@cache\ndef main():\n    pass\n',
    code: 'unsupported.decorator',
    at: 'cache',
    ladder: null,
    message: 'Decorators like @name are not in PyBot v1.',
  },
  {
    name: 'a default value for a parameter (L1)',
    source: 'def main(a=1):\n    return a\n',
    code: 'unsupported.default_argument',
    at: 'a=1',
    ladder: 'L1',
    message: 'Default values for parameters are not supported yet in PyBot v1.',
  },
  {
    name: 'an else after a loop',
    source: 'def main():\n    for x in y:\n        pass\n    else:\n        pass\n',
    code: 'unsupported.loop_else',
    at: 'for x',
    ladder: null,
    message: 'An else after a for or while loop is not in PyBot v1.',
  },
  {
    name: 'a bitwise and operator (PB-040)',
    source: inMain('return 1 & 2'),
    code: 'unsupported.operator',
    at: '1 & 2',
    ladder: null,
    message: 'The operator & is not in PyBot v1.',
  },
  {
    name: 'the bitwise invert operator',
    source: inMain('return ~1'),
    code: 'unsupported.operator',
    at: '~1',
    ladder: null,
    message: 'The operator ~ is not in PyBot v1.',
  },
  {
    name: 'an augmented power assignment',
    source: 'def main():\n    x = 1\n    x **= 2\n',
    code: 'unsupported.operator',
    at: 'x **= 2',
    ladder: null,
    message: 'The operator **= is not in PyBot v1.',
  },
  {
    name: 'an import with as (PB-048)',
    source: 'import math as m\n',
    code: 'unsupported.import_alias',
    at: 'math as m',
    ladder: null,
    message: 'Renaming an import with as is not in PyBot v1.',
  },
  {
    name: 'a star import from math (PB-144)',
    source: 'from math import *\n',
    code: 'unsupported.star_import',
    at: 'from math',
    ladder: null,
    message: 'from math import * is not in PyBot v1. Name the functions you need.',
  },
  {
    name: 'a relative import',
    source: 'from . import x\n',
    code: 'unsupported.relative_import',
    at: 'from .',
    ladder: null,
    message: 'Relative imports are not in PyBot v1.',
  },
];

const TOP_LEVEL_CASES: readonly MessageCase[] = [
  {
    name: 'a statement at the top level (PB-133)',
    source: 'ship.energy\ndef main():\n    return None\n',
    code: 'top_level.not_allowed',
    at: 'ship.energy',
    ladder: null,
    message:
      'Only import, from ... import, def and constant assignments are allowed at the top level. Move this line into a def, such as main().',
  },
  {
    name: 'a top-level assignment that is not a constant (PB-133)',
    source: 'LIMIT = ship.energy\ndef main():\n    return None\n',
    code: 'top_level.not_constant',
    at: 'LIMIT',
    ladder: null,
    message:
      'A top-level assignment must give a constant, such as WARP_RESERVE = 5. Move this line into a def.',
  },
  {
    name: 'a script with no main (PB-133)',
    source: 'LIMIT = 5\n',
    code: 'main.missing',
    at: { line: 1, col: 1 },
    ladder: null,
    message: 'A script needs def main(): with no parameters. The game calls main() on every run.',
  },
  {
    name: 'main given a value instead of a def (PB-133)',
    source: 'def main():\n    return None\nmain = 5\n',
    code: 'main.not_def',
    at: 'main = 5',
    ladder: null,
    message: 'main must be defined with def. Do not give the name main a value.',
  },
  {
    name: 'main with parameters (PB-133)',
    source: 'def main(ship_state):\n    return None\n',
    code: 'main.parameters',
    at: 'def main',
    ladder: null,
    message: 'main() takes no parameters in PyBot. Remove them.',
  },
];

const IMPORT_CASES: readonly MessageCase[] = [
  {
    name: 'a module that is not whitelisted (PB-048)',
    source: 'import os\n',
    code: 'import.module',
    at: 'os',
    ladder: null,
    message: 'Only math, random and pybot can be imported. os is not available.',
  },
  {
    name: 'a name the whitelisted module does not have (PB-138)',
    source: 'from math import sin\ndef main():\n    return None\n',
    code: 'import.member',
    at: 'sin',
    ladder: null,
    message: 'math has no sin in PyBot v1. Its names are: floor, ceil, sqrt, fabs, inf, pi.',
  },
  {
    name: 'an import inside a def',
    source: 'def main():\n    import math\n    return None\n',
    code: 'import.not_top_level',
    at: 'import math',
    ladder: null,
    message: 'Import at the top of the script, not inside a def.',
  },
];

const NAME_CASES: readonly MessageCase[] = [
  {
    name: 'a host global assigned at the top level (PB-144)',
    source: 'ship = 1\ndef main():\n    return None\n',
    code: 'name.reserved',
    at: 'ship',
    ladder: null,
    message: 'ship is a game name and cannot be assigned. Choose another name.',
  },
  {
    name: 'a host global assigned inside a def (PB-144)',
    source: inMain('ship = 1\n    return ship'),
    code: 'name.reserved',
    at: 'ship = 1',
    ladder: null,
    message: 'ship is a game name and cannot be assigned. Choose another name.',
  },
  {
    name: 'a verb assigned inside a def (PB-144)',
    source: inMain('warp = 1\n    return warp'),
    code: 'name.reserved',
    at: 'warp = 1',
    ladder: null,
    message: 'warp is a game name and cannot be assigned. Choose another name.',
  },
  {
    name: 'a helper used without its import (PB-144)',
    source: inMain('return trade_step("Fe")'),
    code: 'name.helper_not_imported',
    at: 'trade_step',
    ladder: null,
    message:
      'trade_step comes from the pybot module. Add from pybot import trade_step at the top of the script.',
  },
  {
    name: 'a name that is not defined',
    source: inMain('return nothing_here'),
    code: 'name.undefined',
    at: 'nothing_here',
    ladder: null,
    message: 'nothing_here is not defined. Check the spelling, or assign it before you use it.',
  },
  {
    name: 'a parameter that is a host global (PB-144)',
    source: 'def main(memory):\n    return memory\n',
    code: 'name.reserved',
    at: 'memory',
    ladder: null,
    message: 'memory is a game name and cannot be assigned. Choose another name.',
  },
  {
    name: 'a def named like a verb (PB-144)',
    source: 'def buy():\n    return None\ndef main():\n    return None\n',
    code: 'name.reserved',
    at: 'def buy',
    ladder: null,
    message: 'buy is a game name and cannot be assigned. Choose another name.',
  },
  {
    name: 'the is operator with a non-None operand (PB-137)',
    source: inMain('return ship is 1'),
    code: 'compare.is_not_none',
    at: 'ship is 1',
    ladder: null,
    message: 'is and is not only work with None here, as in x is None.',
  },
  {
    name: 'round with two arguments (PB-138)',
    source: inMain('return round(1.5, 1)'),
    code: 'call.round_arity',
    at: 'round(1.5',
    ladder: null,
    message: 'round takes exactly one argument in PyBot v1, as in round(x).',
  },
  {
    name: 'a float dictionary key (PB-136)',
    source: inMain('return {1.5: 2}'),
    code: 'dict.key_type',
    at: '1.5',
    ladder: null,
    message: 'Dictionary keys must be str or int in PyBot. This key is a float.',
  },
  {
    name: 'a bool dictionary key (PB-136)',
    source: inMain('return {True: 2}'),
    code: 'dict.key_type',
    at: 'True',
    ladder: null,
    message: 'Dictionary keys must be str or int in PyBot. This key is a bool.',
  },
  {
    name: 'a tuple dictionary key (PB-136)',
    source: inMain('return {(1, 2): 3}'),
    code: 'dict.key_type',
    at: '(1, 2)',
    ladder: null,
    message: 'Dictionary keys must be str or int in PyBot. This key is a tuple.',
  },
  {
    name: 'a list dictionary key (PB-136)',
    source: inMain('return {[1]: 2}'),
    code: 'dict.key_type',
    at: '[1]',
    ladder: null,
    message: 'Dictionary keys must be str or int in PyBot. This key is a list.',
  },
  {
    name: 'a dict dictionary key (PB-136)',
    source: inMain('return {{}: 2}'),
    code: 'dict.key_type',
    at: '{}',
    ladder: null,
    message: 'Dictionary keys must be str or int in PyBot. This key is a dict.',
  },
  {
    name: 'a None dictionary key (PB-136)',
    source: inMain('return {None: 3}'),
    code: 'dict.key_type',
    at: 'None',
    ladder: null,
    message: 'Dictionary keys must be str or int in PyBot. This key is None.',
  },
  {
    name: 'break outside a loop',
    source: inMain('break'),
    code: 'control.break_outside_loop',
    at: 'break',
    ladder: null,
    message: 'break can only be used inside a for or while loop.',
  },
  {
    name: 'continue outside a loop',
    source: inMain('continue'),
    code: 'control.continue_outside_loop',
    at: 'continue',
    ladder: null,
    message: 'continue can only be used inside a for or while loop.',
  },
  {
    name: 'a parameter named twice',
    source: 'def main(a, a):\n    return a\n',
    code: 'parameter.duplicate',
    at: 'a):',
    ladder: null,
    message: 'The parameter a is used twice in this def.',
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
  it.each(PARSE_CASES)('reports $name with its plain-English message', (row) => expectMessage(row));
});

describe('LANGUAGE.md section 2: constructs PyBot v1 does not run', () => {
  it.each(UNSUPPORTED_CASES)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
  it.each(STRUCTURE_CASES)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
});

describe('LANGUAGE.md section 2: the program shape and main (PB-133)', () => {
  it.each(TOP_LEVEL_CASES)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
});

describe('LANGUAGE.md section 4: imports, names and helpers (PB-048, PB-144)', () => {
  it.each(IMPORT_CASES)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
  it.each(NAME_CASES)('reports $name with its plain-English message', (row) => expectMessage(row));
});

describe('LANGUAGE.md section 5: builtins that are not available (PB-139)', () => {
  it.each(UNAVAILABLE_CASES)('reports $name with its plain-English message', (row) =>
    expectMessage(row)
  );
});
