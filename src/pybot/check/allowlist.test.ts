import { describe, expect, it } from 'vitest';
import { assertAccepted, assertRejected } from '../../../tests/pybot/support/checkAssert';

/**
 * Charter (LANGUAGE.md section 2): every statement and expression the v1 allowlist runs is assertAccepted, and
 * an operator or form outside it is refused with its own message (PB-040, PB-042, PB-137).
 */

const inMain = (body: string) =>
  `from pybot.v1 import ship, system, memory\n\ndef main():\n    ${body}\n`;

const ALLOWED_STATEMENTS: readonly (readonly [string, string])[] = [
  ['assignment', inMain('x = 1\n    return x')],
  ['tuple unpacking', inMain('a, b = 1, 2\n    a, b = b, a\n    return a')],
  ['chained assignment', inMain('a = b = 3\n    return a + b')],
  ['augmented +=', inMain('x = 1\n    x += 2\n    return x')],
  ['augmented -=', inMain('x = 1\n    x -= 2\n    return x')],
  ['augmented *=', inMain('x = 1\n    x *= 2\n    return x')],
  ['augmented //=', inMain('x = 1\n    x //= 2\n    return x')],
  ['augmented %=', inMain('x = 1\n    x %= 2\n    return x')],
  ['augmented /=', inMain('x = 1.0\n    x /= 2\n    return x')],
  [
    'if, elif and else',
    inMain(
      'if ship.energy > 0:\n        x = 1\n    elif ship.energy < 0:\n        x = 2\n    else:\n        x = 3\n    return x'
    ),
  ],
  [
    'while with break and continue',
    inMain(
      'n = 0\n    while True:\n        n += 1\n        if n > 3:\n            break\n        continue\n    return n'
    ),
  ],
  [
    'for over a range',
    inMain('total = 0\n    for n in range(3):\n        total += n\n    return total'),
  ],
  ['pass', inMain('pass')],
  ['return with no value', inMain('return')],
  ['an expression statement', inMain('len(ship.cargo)')],
  ['an import of math', 'import math\ndef main():\n    return math.pi\n'],
  ['a from-import of math', 'from math import sqrt\ndef main():\n    return sqrt(4)\n'],
];

const ALLOWED_EXPRESSIONS: readonly (readonly [string, string])[] = [
  [
    'integer, float, string, bool and None literals',
    inMain('return [1, 1.5, "s", True, False, None]'),
  ],
  ['underscores between digits (PB-137)', inMain('return 1_000 + 1_0.5_0')],
  ['arithmetic', inMain('return 1 + 2 - 3 * 4 / 5 // 6 % 7 ** 2')],
  ['unary minus, plus and not', inMain('return -1 + +2 * -3 == -7 or not True')],
  ['comparisons', inMain('return 1 == 1 and 1 != 2 and 1 < 2 and 2 <= 2 and 3 > 2 and 3 >= 3')],
  ['a chained comparison (PB-137)', inMain('x = 3\n    return 0 < x < 10')],
  ['is None and is not None (PB-137)', inMain('x = None\n    return x is None or x is not None')],
  ['in and not in', inMain('return 1 in [1, 2] and 3 not in (1, 2)')],
  ['boolean and or', inMain('return 0 or 5 and 6')],
  ['a call and an index', inMain('return len(ship.cargo) + [1, 2][0]')],
  ['attribute reads on host records', inMain('return ship.energy + system.id')],
  ['a dict literal with str keys', inMain('return {"Fe": 1, "Cu": 2}')],
  ['a dict literal with int keys (PB-136)', inMain('return {1: "a", 2: "b"}')],
  ['a list and a tuple literal', inMain('return ([1], (2, 3))')],
  ['a parenthesised expression', inMain('return (1 + 2) * 3')],
  ['a subscript store into a local list', inMain('xs = [0]\n    xs[0] = 1\n    return xs')],
  ['a subscript store into memory (PB-051)', inMain('memory["visited"] = 1\n    return None')],
];

const ACCEPTED_TOP_LEVEL: readonly (readonly [string, string])[] = [
  ['an int constant (PB-133)', 'WARP_RESERVE = 5\ndef main():\n    return None\n'],
  ['a negative constant', 'NEG = -5\ndef main():\n    return None\n'],
  ['a str, bool and None constant', 'A = "a"\nB = True\nC = None\ndef main():\n    return None\n'],
  [
    'a tuple, list and dict of constants',
    'T = (1, 2)\nL = [1, 2]\nD = {"k": 1}\ndef main():\n    return None\n',
  ],
  ['a tuple of targets', 'A, B = 1, 2\ndef main():\n    return None\n'],
  [
    'from pybot.v1 import submodule',
    'from pybot.v1 import cargo, flight\ndef main():\n    return None\n',
  ],
  [
    'from pybot.v1 import names',
    'from pybot.v1 import Element, trade, route_cost\ndef main():\n    return trade(Element.Fe)\n',
  ],
];

const REFUSED_OPERATORS: readonly (readonly [string, string])[] = [
  ['a left shift', inMain('return 1 << 2')],
  ['a right shift', inMain('return 8 >> 2')],
  ['a bitwise or', inMain('return 1 | 2')],
  ['a bitwise xor', inMain('return 1 ^ 2')],
  ['a matrix multiply', inMain('return 1 @ 2')],
  ['an augmented bitwise or', inMain('x = 1\n    x |= 2\n    return x')],
  ['an augmented shift', inMain('x = 1\n    x <<= 2\n    return x')],
];

describe('LANGUAGE.md section 2: statements PyBot v1 runs', () => {
  it.each(ALLOWED_STATEMENTS)('accepts %s', (_label, source) => {
    assertAccepted(source);
  });
});

describe('LANGUAGE.md section 2 and 3: expressions PyBot v1 runs', () => {
  it.each(ALLOWED_EXPRESSIONS)('accepts %s', (_label, source) => {
    assertAccepted(source);
  });
});

describe('LANGUAGE.md section 2: top-level forms PyBot v1 accepts (PB-133)', () => {
  it.each(ACCEPTED_TOP_LEVEL)('accepts %s', (_label, source) => {
    assertAccepted(source);
  });
});

describe('LANGUAGE.md section 2: an attribute store is refused, not run (API.md section 2)', () => {
  it('refuses ship.energy = 0 with the attribute code', () => {
    const codes = assertRejected(inMain('ship.energy = 0\n    return None')).map(
      (item) => item.code
    );
    expect(codes).toEqual(['assign.attribute']);
  });
});

describe('LANGUAGE.md section 2 and 3: operators outside the allowlist are refused (PB-040)', () => {
  it.each(REFUSED_OPERATORS)('refuses %s with the operator message', (_label, source) => {
    const diagnostics = assertRejected(source);
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics.every((item) => item.code === 'unsupported.operator')).toBe(true);
  });
});
