import type { UnsupportedCode } from './codes';
import { type Detail, fixed, type MessageSpec } from './messageSpec';

/**
 * One message per refusal of a construct: the grammar's constructs (LANGUAGE.md section 2) and the forms Check
 * refuses after parsing. The ladder step says which L-step adds it (section 10); a refusal with no step is not on
 * the ladder.
 */
export const UNSUPPORTED_MESSAGES: Readonly<Record<UnsupportedCode, MessageSpec>> = Object.freeze({
  'unsupported.lambda': fixed('lambda is not supported yet in PyBot v1.', 'L7'),
  'unsupported.comprehension': fixed('Comprehensions are not supported yet in PyBot v1.', 'L3'),
  'unsupported.set': fixed('Set literals like {1, 2} are not in PyBot v1. Use a list instead.'),
  'unsupported.slice': fixed('Slices like x[1:3] are not supported yet in PyBot v1.', 'L5'),
  'unsupported.keyword_argument': fixed(
    'Keyword arguments like key=value are not supported yet in PyBot v1.',
    'L1'
  ),
  'unsupported.triple_quoted_string': fixed(
    'Triple-quoted strings are not supported yet in PyBot v1.',
    'L6'
  ),
  'unsupported.f_string': fixed('f-strings are not supported yet in PyBot v1.', 'L4'),
  'unsupported.bytes': fixed('Bytes literals like b"x" are not in PyBot v1.'),
  'unsupported.raw_string': fixed('Raw strings like r"x" are not in PyBot v1.'),
  'unsupported.unicode_name_escape': fixed('The \\N{...} escape in a string is not in PyBot v1.'),
  'unsupported.hex_number': fixed(
    'Hexadecimal numbers like 0xFF are not supported yet in PyBot v1.',
    'L6'
  ),
  'unsupported.octal_number': fixed(
    'Octal numbers like 0o7 are not supported yet in PyBot v1.',
    'L6'
  ),
  'unsupported.binary_number': fixed(
    'Binary numbers like 0b1 are not supported yet in PyBot v1.',
    'L6'
  ),
  'unsupported.complex_number': fixed('Complex numbers like 1j are not in PyBot v1.'),
  'unsupported.class': fixed('class is not in PyBot v1. Use a def function instead.'),
  'unsupported.try': fixed('try and except are not supported yet in PyBot v1.', 'L8'),
  'unsupported.with': fixed('with is not in PyBot v1.'),
  'unsupported.async': fixed('async is not in PyBot v1.'),
  'unsupported.global': fixed('global is not supported yet in PyBot v1.', 'L10'),
  'unsupported.nonlocal': fixed('nonlocal is not supported yet in PyBot v1.', 'L10'),
  'unsupported.del': fixed('del is not in PyBot v1.'),
  'unsupported.assert': fixed('assert is not in PyBot v1.'),
  'unsupported.raise': fixed('raise is not in PyBot v1.'),
  'unsupported.semicolon': fixed(
    'Put each statement on its own line. Semicolons are not in PyBot v1.'
  ),
  'unsupported.backslash_continuation': fixed(
    'A backslash at the end of a line is not in PyBot v1. Put the expression in brackets instead.'
  ),
  'unsupported.yield': fixed('yield is not in PyBot v1.'),
  'unsupported.await': fixed('await is not in PyBot v1.'),
  'unsupported.walrus': fixed('The := operator is not in PyBot v1.'),
  'unsupported.ternary': fixed('The form a if test else b is not supported yet in PyBot v1.', 'L2'),
  'unsupported.nested_def': fixed(
    'A def inside another def is not supported yet in PyBot v1.',
    'L10'
  ),
  'unsupported.decorator': fixed('Decorators like @name are not in PyBot v1.'),
  'unsupported.default_argument': fixed(
    'Default values for parameters are not supported yet in PyBot v1.',
    'L1'
  ),
  'unsupported.loop_else': fixed('An else after a for or while loop is not in PyBot v1.'),
  'unsupported.operator': {
    text: ({ subject }: Detail) => `The operator ${subject} is not in PyBot v1.`,
    ladder: null,
  },
  'unsupported.import_alias': fixed('Renaming an import with as is not in PyBot v1.'),
  'unsupported.star_import': {
    text: ({ subject }: Detail) =>
      `from ${subject} import * is not in PyBot v1. Name the functions you need.`,
    ladder: null,
  },
  'unsupported.relative_import': fixed('Relative imports are not in PyBot v1.'),
});
