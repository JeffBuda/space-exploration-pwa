import { describe, expect, it } from 'vitest';
import {
  assertKind,
  constructsIn,
  nth,
  parseError,
  parsedModule,
} from '../../../tests/pybot/support/astAssert';
import { parseSource } from './parse';

const firstStatement = (source: string) => nth(parsedModule(parseSource(source)).body, 0);

const valueOf = (source: string) => {
  const statement = firstStatement(source);
  assertKind(statement, 'Assign');
  return statement.value;
};

describe('syntax forms: chained comparison, underscores, is None (PB-137)', () => {
  it('parses a chained comparison as one Compare with two operators and three operands', () => {
    const statement = firstStatement('0 < x < 10\n');
    assertKind(statement, 'Expr');
    assertKind(statement.value, 'Compare');
    expect(statement.value.ops).toEqual(['Lt', 'Lt']);
    expect(statement.value.comparators).toHaveLength(2);
  });

  it('parses 1_000 as the integer 1000 and 1_0.5_0e1_0 as a float', () => {
    const integer = valueOf('x = 1_000\n');
    assertKind(integer, 'Constant');
    expect(integer.literal).toEqual({ type: 'int', value: 1000n });
    const float = valueOf('x = 1_0.5_0e1_0\n');
    assertKind(float, 'Constant');
    expect(float.literal).toEqual({ type: 'float', value: 10.5e10 });
  });

  it('parses is None and is not None as Compare with Is and IsNot against None', () => {
    const isNone = firstStatement('x is None\n');
    assertKind(isNone, 'Expr');
    assertKind(isNone.value, 'Compare');
    expect(isNone.value.ops).toEqual(['Is']);
    const isNotNone = firstStatement('x is not None\n');
    assertKind(isNotNone, 'Expr');
    assertKind(isNotNone.value, 'Compare');
    expect(isNotNone.value.ops).toEqual(['IsNot']);
  });

  it.each([
    ['0xFF', 'hex_number'],
    ['0b1', 'binary_number'],
    ['0o7', 'octal_number'],
  ])('gives %s the named node %s, not a syntax error', (literal, construct) => {
    const value = valueOf(`x = ${literal}\n`);
    assertKind(value, 'Unsupported');
    expect(value.construct).toBe(construct);
  });

  it.each([`x = """a"""\n`, `x = '''a\nb'''\n`])(
    'gives the triple-quoted string %j the named node triple_quoted_string',
    (source) => {
      const value = valueOf(source);
      assertKind(value, 'Unsupported');
      expect(value.construct).toBe('triple_quoted_string');
    }
  );

  it.each([
    ['f"a"', 'f_string'],
    ['b"a"', 'bytes'],
    ['r"a"', 'raw_string'],
    ['rb"a"', 'bytes'],
  ])('gives the prefixed string %s the named node %s', (literal, construct) => {
    const value = valueOf(`x = ${literal}\n`);
    assertKind(value, 'Unsupported');
    expect(value.construct).toBe(construct);
  });

  it('keeps a plain string and a u-prefixed string as ordinary str constants', () => {
    const plain = valueOf('x = "a"\n');
    assertKind(plain, 'Constant');
    expect(plain.literal).toEqual({ type: 'str', value: 'a' });
    const prefixed = valueOf('x = u"b"\n');
    assertKind(prefixed, 'Constant');
    expect(prefixed.literal).toEqual({ type: 'str', value: 'b' });
  });
});

describe('operator precedence and associativity', () => {
  it('binds ** tighter than unary minus on its left: -2 ** 2 is minus (2 ** 2)', () => {
    const value = valueOf('x = -2 ** 2\n');
    assertKind(value, 'UnaryOp');
    expect(value.op).toBe('USub');
    assertKind(value.operand, 'BinOp');
    expect(value.operand.op).toBe('Pow');
  });

  it('makes ** right-associative: 2 ** 3 ** 2 is 2 ** (3 ** 2)', () => {
    const value = valueOf('x = 2 ** 3 ** 2\n');
    assertKind(value, 'BinOp');
    expect(value.op).toBe('Pow');
    assertKind(value.left, 'Constant');
    assertKind(value.right, 'BinOp');
    expect(value.right.op).toBe('Pow');
  });

  it('makes + left-associative: a + b + c is (a + b) + c', () => {
    const value = valueOf('x = a + b + c\n');
    assertKind(value, 'BinOp');
    assertKind(value.left, 'BinOp');
    expect(value.left.op).toBe('Add');
  });

  it('flattens and into one BoolOp and nests or over and in a or b and c', () => {
    const flat = valueOf('x = a and b and c\n');
    assertKind(flat, 'BoolOp');
    expect(flat.values).toHaveLength(3);
    const mixed = valueOf('x = a or b and c\n');
    assertKind(mixed, 'BoolOp');
    expect(mixed.op).toBe('Or');
    assertKind(nth(mixed.values, 1), 'BoolOp');
  });

  it('parses a parenthesised expression as its inner node, with no wrapper', () => {
    const value = valueOf('x = (a)\n');
    assertKind(value, 'Name');
    expect(value.id).toBe('a');
  });
});

describe('statements', () => {
  it('parses tuple unpacking into a Tuple with Store context on the left', () => {
    const statement = firstStatement('a, b = b, a\n');
    assertKind(statement, 'Assign');
    const target = nth(statement.targets, 0);
    assertKind(target, 'Tuple');
    expect(target.ctx).toBe('Store');
    assertKind(statement.value, 'Tuple');
    expect(statement.value.ctx).toBe('Load');
  });

  it('parses an augmented assignment to a subscript with Store context', () => {
    const statement = firstStatement('x[0] += 1\n');
    assertKind(statement, 'AugAssign');
    expect(statement.op).toBe('Add');
    assertKind(statement.target, 'Subscript');
    expect(statement.target.ctx).toBe('Store');
  });

  it('parses an assignment chain as several targets and one value', () => {
    const statement = firstStatement('a = b = 1\n');
    assertKind(statement, 'Assign');
    expect(statement.targets).toHaveLength(2);
  });

  it('parses elif as a nested If inside orelse', () => {
    const statement = firstStatement('if a:\n  x\nelif b:\n  y\nelse:\n  z\n');
    assertKind(statement, 'If');
    const nested = nth(statement.orelse, 0);
    assertKind(nested, 'If');
    expect(nested.orelse).toHaveLength(1);
  });

  it('parses else clauses of while and for into orelse', () => {
    const loop = firstStatement('for x in y:\n    pass\nelse:\n    pass\n');
    assertKind(loop, 'For');
    expect(loop.orelse).toHaveLength(1);
    const whileLoop = firstStatement('while x:\n    pass\nelse:\n    pass\n');
    assertKind(whileLoop, 'While');
    expect(whileLoop.orelse).toHaveLength(1);
  });

  it('parses a one-line block such as if x: y = 1', () => {
    const statement = firstStatement('if x: y = 1\n');
    assertKind(statement, 'If');
    expect(statement.body.map((node) => node.kind)).toEqual(['Assign']);
  });

  it('parses a trailing semicolon as no node at all', () => {
    const module = parsedModule(parseSource('x = 1;\n'));
    expect(module.body.map((node) => node.kind)).toEqual(['Assign']);
  });

  it('parses a semicolon between statements as one semicolon node whose children are the statements', () => {
    const statement = firstStatement('x = 1; y = 2\n');
    assertKind(statement, 'Unsupported');
    expect(statement.construct).toBe('semicolon');
    expect(statement.children.map((node) => node.kind)).toEqual(['Assign', 'Assign']);
  });

  it('parses decorators and default values into a FunctionDef', () => {
    const statement = firstStatement('@dec\ndef f(a, b=1):\n    return a\n');
    assertKind(statement, 'FunctionDef');
    expect(statement.name).toBe('f');
    expect(statement.decorators.map((node) => node.kind)).toEqual(['Name']);
    expect(statement.params.map((param) => param.name)).toEqual(['a', 'b']);
    expect(statement.params[0]?.default).toBeNull();
    expect(statement.params[1]?.default?.kind).toBe('Constant');
  });

  it('parses import, aliased import, from-import, star import and relative import', () => {
    const body = parsedModule(
      parseSource(
        'import math\nimport math as m\nfrom math import sqrt, floor\nfrom pybot import *\nfrom . import x\n'
      )
    ).body;
    const plain = nth(body, 0);
    assertKind(plain, 'Import');
    expect(plain.names.map((alias) => [alias.name, alias.asname])).toEqual([['math', null]]);
    const aliased = nth(body, 1);
    assertKind(aliased, 'Import');
    expect(aliased.names.map((alias) => alias.asname)).toEqual(['m']);
    const named = nth(body, 2);
    assertKind(named, 'ImportFrom');
    expect(named.module).toBe('math');
    expect(named.names.map((alias) => alias.name)).toEqual(['sqrt', 'floor']);
    const star = nth(body, 3);
    assertKind(star, 'ImportFrom');
    expect(star.names.map((alias) => alias.name)).toEqual(['*']);
    const relative = nth(body, 4);
    assertKind(relative, 'ImportFrom');
    expect(relative.module).toBeNull();
    expect(relative.level).toBe(1);
  });

  it('parses a file with only comments as an empty module', () => {
    expect(parsedModule(parseSource('# only a comment\n')).body).toEqual([]);
  });
});

describe('named nodes for parse-wide constructs (PB-042): every one parses, none is a syntax error', () => {
  it.each([
    ['lambda', 'f = lambda x: x\n'],
    ['yield', 'def g():\n    yield 1\n'],
    ['await', 'x = await y\n'],
    ['walrus', '(x := 1)\n'],
    ['comprehension', 'x = [a for a in b]\n'],
    ['comprehension', 'x = (a for a in b)\n'],
    ['comprehension', 'x = {a: b for a in c}\n'],
    ['set', 'x = {1, 2}\n'],
    ['slice', 'x[1:2]\n'],
    ['keyword_argument', 'f(a=1)\n'],
    ['complex_number', 'x = 1j\n'],
    ['unicode_name_escape', 'x = "\\N{DASH}"\n'],
    ['class', 'class A:\n    pass\n'],
    ['try', 'try:\n    pass\nexcept E:\n    pass\n'],
    ['with', 'with a:\n    pass\n'],
    ['async', 'async def f():\n    pass\n'],
    ['global', 'global x\n'],
    ['nonlocal', 'def f():\n    nonlocal x\n'],
    ['del', 'del x\n'],
    ['assert', 'assert x\n'],
    ['raise', 'raise E\n'],
  ])('gives %s its named Unsupported node for %j', (construct, source) => {
    expect(constructsIn(parsedModule(parseSource(source)))).toContain(construct);
  });

  it('keeps a ternary as IfExp, because CPython has a node for it and Check names it later', () => {
    const value = valueOf('x = a if b else c\n');
    assertKind(value, 'IfExp');
  });
});

describe('syntax errors are reported as syntax with the line of the bad token', () => {
  it('reports a missing colon on the header line', () => {
    const error = parseError(parseSource('if x\n    pass\n'));
    expect(error.code).toBe('syntax');
    expect(error.span.line).toBe(1);
  });

  it.each(['f() = 1\n', '1 = x\n', 'a, b += 1\n'])(
    'rejects the invalid target in %j as syntax',
    (source) => {
      expect(parseError(parseSource(source)).code).toBe('syntax');
    }
  );

  it('reports an unterminated string on its own line', () => {
    const error = parseError(parseSource('x = 1\ny = "abc\n'));
    expect(error.code).toBe('syntax');
    expect(error.span.line).toBe(2);
  });

  it('reports an unexpected indent at top level', () => {
    expect(parseError(parseSource('    x = 1\n')).code).toBe('syntax');
  });

  it('reports the line of an error inside a block, not the line of the block header', () => {
    const error = parseError(parseSource('if x:\n    y = 1\n    z = = 2\n'));
    expect(error.code).toBe('syntax');
    expect(error.span.line).toBe(3);
  });

  it('reports a sum of 65 terms as too_deep, because chains longer than 64 are refused (PB-053 safety)', () => {
    const sum = Array.from({ length: 65 }, () => 'x').join(' +\n    ');
    expect(parseError(parseSource(`y = (\n    ${sum})\n`)).code).toBe('too_deep');
  });
});
