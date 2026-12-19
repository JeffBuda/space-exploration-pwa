import type { BinaryOperator, CompareOperator, Span, UnaryOperator } from '../ast/nodes';
import { equalOutcome, orderOf } from './comparison';
import { errorAt, type PyError } from './errors';
import { contains } from './membership';
import { fail, ok, type Outcome } from './outcome';
import { NUMERIC_OPERATIONS } from './numericOperations';
import { concatenate, isSequence, repeat } from './sequences';
import {
  boolValue,
  floatValue,
  intValue,
  numericOf,
  truthy,
  typeName,
  type Numeric,
  type Value,
} from './values';

const SYMBOLS: Readonly<Record<BinaryOperator, string>> = Object.freeze({
  Add: '+',
  Sub: '-',
  Mult: '*',
  MatMult: '@',
  Div: '/',
  FloorDiv: '//',
  Mod: '%',
  Pow: '**',
  LShift: '<<',
  RShift: '>>',
  BitOr: '|',
  BitXor: '^',
  BitAnd: '&',
});

function notYet(symbol: string, span: Span): Outcome<never> {
  return fail(errorAt('NotYetSupported', `PyBot does not run the operator '${symbol}' yet`, span));
}

/** `+ - * /` on numbers (a bool counts as an int). Any other operator is reported as not yet supported. */
export function binaryOperation(
  op: BinaryOperator,
  left: Value,
  right: Value,
  span: Span
): Outcome<Value> {
  const first = numericOf(left);
  const second = numericOf(right);
  if (first !== undefined && second !== undefined) {
    return numericOperation(op, first, second, span);
  }
  if (isSequence(left) || isSequence(right)) {
    return sequenceOperation(op, left, right, span);
  }
  return fail(unsupportedOperands(op, left, right, span));
}

/** `seq + seq` of one kind and `seq * int` in either order; every other mix is a TypeError. */
function sequenceOperation(
  op: BinaryOperator,
  left: Value,
  right: Value,
  span: Span
): Outcome<Value> {
  if (op === 'Add' && isSequence(left)) {
    return concatenate(left, right, span);
  }
  if (op === 'Mult' && isSequence(left)) {
    return repeat(left, right, span);
  }
  if (op === 'Mult' && isSequence(right)) {
    return repeat(right, left, span);
  }
  return fail(unsupportedOperands(op, left, right, span));
}

function numericOperation(
  op: BinaryOperator,
  left: Numeric,
  right: Numeric,
  span: Span
): Outcome<Value> {
  const operation = NUMERIC_OPERATIONS[op];
  return operation === undefined ? notYet(SYMBOLS[op], span) : operation(left, right, span);
}

function unsupportedOperands(op: BinaryOperator, left: Value, right: Value, span: Span): PyError {
  const message = `unsupported operand type(s) for ${SYMBOLS[op]}: '${typeName(left)}' and '${typeName(right)}'`;
  return errorAt('TypeError', message, span);
}

/** Unary `not`, `-` and `+`. Invert is not in v1 (LANGUAGE.md section 2), so it is reported as not yet supported. */
export function unaryOperation(op: UnaryOperator, operand: Value, span: Span): Outcome<Value> {
  if (op === 'Not') {
    return ok(boolValue(!truthy(operand)));
  }
  if (op === 'Invert') {
    return notYet('~', span);
  }
  const numeric = numericOf(operand);
  if (numeric === undefined) {
    const symbol = op === 'USub' ? '-' : '+';
    return fail(
      errorAt('TypeError', `bad operand type for unary ${symbol}: '${typeName(operand)}'`, span)
    );
  }
  return ok(negateOrKeep(op, numeric));
}

/** Integer negation is written as `0 - x` so that zero stays +0 (Python has no negative int zero). */
function negateOrKeep(op: 'USub' | 'UAdd', numeric: Numeric): Value {
  if (op === 'UAdd') {
    return numeric.isFloat ? floatValue(numeric.value) : intValue(numeric.value);
  }
  return numeric.isFloat ? floatValue(-numeric.value) : intValue(0 - numeric.value);
}

/** Each comparison operator as one function, so the dispatch is a table and not a long switch (QUALITY.md). */
type Comparison = (left: Value, right: Value, span: Span) => Outcome<boolean>;

const ORDER_SYMBOLS: Readonly<Record<'Lt' | 'LtE' | 'Gt' | 'GtE', string>> = Object.freeze({
  Lt: '<',
  LtE: '<=',
  Gt: '>',
  GtE: '>=',
});

const ORDER_TESTS: Readonly<Record<'Lt' | 'LtE' | 'Gt' | 'GtE', (sign: number) => boolean>> =
  Object.freeze({
    Lt: (sign) => sign < 0,
    LtE: (sign) => sign <= 0,
    Gt: (sign) => sign > 0,
    GtE: (sign) => sign >= 0,
  });

const negate = (answer: Outcome<boolean>): Outcome<boolean> =>
  answer.ok ? ok(!answer.value) : answer;

const COMPARISONS: Readonly<Record<CompareOperator, Comparison>> = Object.freeze({
  Eq: equalOutcome,
  NotEq: (left, right, span) => negate(equalOutcome(left, right, span)),
  Lt: (left, right, span) => ordering('Lt', left, right, span),
  LtE: (left, right, span) => ordering('LtE', left, right, span),
  Gt: (left, right, span) => ordering('Gt', left, right, span),
  GtE: (left, right, span) => ordering('GtE', left, right, span),
  Is: (left, right, span) => identity('Is', left, right, span),
  IsNot: (left, right, span) => identity('IsNot', left, right, span),
  In: (left, right, span) => contains(right, left, span),
  NotIn: (left, right, span) => negate(contains(right, left, span)),
});

/** One link of a comparison chain (`a < b`). Ordering uses NaN-safe comparisons, so `nan < 1` is False. */
export function compareOperation(
  op: CompareOperator,
  left: Value,
  right: Value,
  span: Span
): Outcome<boolean> {
  return COMPARISONS[op](left, right, span);
}

function identity(op: 'Is' | 'IsNot', left: Value, right: Value, span: Span): Outcome<boolean> {
  if (left.type !== 'None' && right.type !== 'None') {
    return fail(errorAt('NotYetSupported', "PyBot only compares with 'is' against None", span));
  }
  const same = left.type === 'None' && right.type === 'None';
  return ok(op === 'Is' ? same : !same);
}

function ordering(
  op: 'Lt' | 'LtE' | 'Gt' | 'GtE',
  left: Value,
  right: Value,
  span: Span
): Outcome<boolean> {
  const sign = orderOf(left, right, ORDER_SYMBOLS[op], span);
  return sign.ok ? ok(ORDER_TESTS[op](sign.value)) : sign;
}
