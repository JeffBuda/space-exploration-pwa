import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parsedModule, nth, assertKind } from '../../../tests/pybot/support/astAssert';
import { toNormalForm, type Json } from '../../../tests/pybot/support/normalForm';
import { parseSource } from './parse';

const SEED = 20261218;
const RUNS = 300;

/** Fragments that stress the lexer, the pre-pass and the grammar together. */
const FRAGMENTS = [
  'x',
  'y1',
  '_',
  'if',
  'else',
  'def',
  'return',
  'lambda',
  '**',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ':',
  '=',
  '+',
  '-',
  '*',
  '/',
  ',',
  '.',
  '#',
  '"',
  "'",
  '\\',
  '\n',
  ' ',
  '  ',
  '1',
  '0x1',
  '1_0',
  '"""',
  '\u0001',
  '\u0002',
  'é',
  ';',
  '@',
  '<',
  '>',
  'is',
  'not',
  'in',
  '#c',
];

describe('random text never breaks the parser (L3)', () => {
  it('always returns an outcome; an error span points inside the source', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...FRAGMENTS), { maxLength: 60 }), (parts) => {
        const source = parts.join('');
        const outcome = parseSource(source);
        if (outcome.ok) {
          expect(outcome.module.kind).toBe('Module');
          return;
        }
        expect(outcome.error.span.line).toBeGreaterThanOrEqual(1);
        expect(outcome.error.span.col).toBeGreaterThanOrEqual(1);
        expect(outcome.error.span.line).toBeLessThanOrEqual(source.split('\n').length);
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });

  it('parses the same source to the same outcome every time (determinism)', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...FRAGMENTS), { maxLength: 40 }), (parts) => {
        const source = parts.join('');
        expect(parseSource(source)).toEqual(parseSource(source));
      }),
      { seed: SEED, numRuns: 100 }
    );
  });
});

interface Expr {
  readonly text: string;
  readonly norm: Json;
}

const NAMES = ['a', 'b', 'ship', 'x1'] as const;
const INTS: readonly (readonly [string, number])[] = [
  ['0', 0],
  ['7', 7],
  ['1_000', 1000],
];
const BIN: readonly (readonly [string, string])[] = [
  ['+', 'Add'],
  ['-', 'Sub'],
  ['*', 'Mult'],
  ['/', 'Div'],
  ['//', 'FloorDiv'],
  ['%', 'Mod'],
  ['**', 'Pow'],
];

const name = (id: string): Expr => ({ text: id, norm: { kind: 'Name', id, ctx: 'Load' } });

/** Random expressions with the text and the expected normal form built together, so the oracle is hand-written. */
function expressionArbitrary(depth: number): fc.Arbitrary<Expr> {
  const leaves = fc.oneof(
    fc.constantFrom(...NAMES).map(name),
    fc.constantFrom(...INTS).map(([text, value]) => ({
      text,
      norm: { kind: 'Constant', type: 'int', value: String(value) },
    }))
  );
  if (depth <= 0) {
    return leaves;
  }
  const inner = expressionArbitrary(depth - 1);
  return fc.oneof(
    leaves,
    fc.tuple(fc.constantFrom(...BIN), inner, inner).map(([[sym, op], left, right]) => ({
      text: `(${left.text} ${sym} ${right.text})`,
      norm: { kind: 'BinOp', left: left.norm, op, right: right.norm },
    })),
    inner.map((operand) => ({
      text: `(-${operand.text})`,
      norm: { kind: 'UnaryOp', op: 'USub', operand: operand.norm },
    })),
    fc.tuple(fc.constantFrom(...NAMES), inner, inner).map(([callee, first, second]) => ({
      text: `${callee}(${first.text}, ${second.text})`,
      norm: {
        kind: 'Call',
        func: name(callee).norm,
        args: [first.norm, second.norm],
      },
    }))
  );
}

describe('generated expressions parse to the tree the generator built (L3)', () => {
  it('parses every generated assignment value to its expected normal form', () => {
    fc.assert(
      fc.property(expressionArbitrary(4), (expr) => {
        const outcome = parseSource(`x = ${expr.text}\n`);
        const module = parsedModule(outcome);
        const statement = nth(module.body, 0);
        assertKind(statement, 'Assign');
        expect(toNormalForm(statement.value)).toEqual(expr.norm);
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });

  it('gives each statement on its own physical line the line number it was written on', () => {
    fc.assert(
      fc.property(fc.array(fc.nat({ max: 2 }), { minLength: 1, maxLength: 30 }), (blankLines) => {
        const lines: string[] = [];
        const expected = blankLines.map((blanks) => {
          lines.push(...Array.from({ length: blanks }, () => ''));
          lines.push(`x${lines.length} = 1`);
          return lines.length;
        });
        const module = parsedModule(parseSource(`${lines.join('\n')}\n`));
        expect(module.body.map((statement) => statement.span.line)).toEqual(expected);
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });
});
