import type { BinaryOperator, CompareOperator, Span, UnaryOperator } from '../ast/nodes';
import { errorAt, type PyError } from './errors';
import {
  boolValue,
  floatValue,
  intValue,
  isIntInRange,
  numericOf,
  strValue,
  truthy,
  typeName,
  type Numeric,
  type Value,
} from './values';

export type Outcome<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: PyError };

const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
const fail = (error: PyError): Outcome<never> => ({ ok: false, error });

/** Operators the VM runs now. Later steps (S2-2 and up) add the rest, each with its own charter. */
const ARITHMETIC: Partial<Readonly<Record<BinaryOperator, (x: number, y: number) => number>>> =
  Object.freeze({
    Add: (x, y) => x + y,
    Sub: (x, y) => x - y,
    Mult: (x, y) => x * y,
  });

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
  if (op === 'Add' && left.type === 'str' && right.type === 'str') {
    return ok(strValue(left.value + right.value));
  }
  if (isSequence(left) || isSequence(right)) {
    return sequenceOperation(op, left, right, span);
  }
  return fail(unsupportedOperands(op, left, right, span));
}

/** Python accepts `seq + seq` of one kind and `seq * int`; those wait for S2-3. Every other mix is a TypeError. */
function sequenceOperation(
  op: BinaryOperator,
  left: Value,
  right: Value,
  span: Span
): Outcome<Value> {
  const concatenates = op === 'Add' && left.type === right.type;
  const repeats = op === 'Mult' && (isInteger(left) || isInteger(right));
  return concatenates || repeats
    ? notYet(SYMBOLS[op], span)
    : fail(unsupportedOperands(op, left, right, span));
}

function isInteger(value: Value): boolean {
  return numericOf(value)?.isFloat === false;
}

function numericOperation(
  op: BinaryOperator,
  left: Numeric,
  right: Numeric,
  span: Span
): Outcome<Value> {
  if (op === 'Div') {
    return divide(left, right, span);
  }
  const arithmetic = ARITHMETIC[op];
  if (arithmetic === undefined) {
    return notYet(SYMBOLS[op], span);
  }
  const result = arithmetic(left.value, right.value);
  if (left.isFloat || right.isFloat) {
    return ok(floatValue(result));
  }
  return isIntInRange(result)
    ? ok(intValue(result))
    : fail(
        errorAt('OverflowError', 'integer result is outside the PyBot range of +/-(2^53 - 1)', span)
      );
}

/** True division always gives a float, so `4 / 2` is `2.0` (LANGUAGE.md section 3). */
function divide(left: Numeric, right: Numeric, span: Span): Outcome<Value> {
  if (right.value === 0) {
    const message = left.isFloat || right.isFloat ? 'float division by zero' : 'division by zero';
    return fail(errorAt('ZeroDivisionError', message, span));
  }
  return ok(floatValue(left.value / right.value));
}

function isSequence(value: Value): boolean {
  return value.type === 'str' || value.type === 'list' || value.type === 'tuple';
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

const COMPARISONS: Readonly<Record<CompareOperator, Comparison>> = Object.freeze({
  Eq: (left, right) => ok(equal(left, right)),
  NotEq: (left, right) => ok(!equal(left, right)),
  Lt: (left, right, span) => ordering('Lt', left, right, span),
  LtE: (left, right, span) => ordering('LtE', left, right, span),
  Gt: (left, right, span) => ordering('Gt', left, right, span),
  GtE: (left, right, span) => ordering('GtE', left, right, span),
  Is: (left, right, span) => identity('Is', left, right, span),
  IsNot: (left, right, span) => identity('IsNot', left, right, span),
  In: (_left, _right, span) =>
    fail(errorAt('NotYetSupported', "PyBot does not run 'in' yet", span)),
  NotIn: (_left, _right, span) =>
    fail(errorAt('NotYetSupported', "PyBot does not run 'not in' yet", span)),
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

const ORDER_SYMBOLS: Readonly<Record<'Lt' | 'LtE' | 'Gt' | 'GtE', string>> = Object.freeze({
  Lt: '<',
  LtE: '<=',
  Gt: '>',
  GtE: '>=',
});

function ordering(
  op: 'Lt' | 'LtE' | 'Gt' | 'GtE',
  left: Value,
  right: Value,
  span: Span
): Outcome<boolean> {
  const first = numericOf(left);
  const second = numericOf(right);
  const comparison =
    first !== undefined && second !== undefined
      ? compareValues(first.value, second.value)
      : compareStrings(left, right);
  if (comparison === undefined) {
    const message = `'${ORDER_SYMBOLS[op]}' not supported between instances of '${typeName(left)}' and '${typeName(right)}'`;
    return fail(errorAt('TypeError', message, span));
  }
  return ok(ORDER_TESTS[op](comparison));
}

const ORDER_TESTS: Readonly<Record<'Lt' | 'LtE' | 'Gt' | 'GtE', (sign: number) => boolean>> =
  Object.freeze({
    Lt: (sign) => sign < 0,
    LtE: (sign) => sign <= 0,
    Gt: (sign) => sign > 0,
    GtE: (sign) => sign >= 0,
  });

/** -1, 0 or 1; NaN when the operands are unordered, which makes every ordering test false. */
function compareValues<T extends number | string>(x: T, y: T): number {
  if (x < y) {
    return -1;
  }
  if (x > y) {
    return 1;
  }
  return x === y ? 0 : Number.NaN;
}

function compareStrings(left: Value, right: Value): number | undefined {
  if (left.type !== 'str' || right.type !== 'str') {
    return undefined;
  }
  return compareValues(left.value, right.value);
}

/** Equality as Python defines it for the values PyBot has: numbers compare by value across int and float. */
export function equal(left: Value, right: Value): boolean {
  const first = numericOf(left);
  const second = numericOf(right);
  if (first !== undefined && second !== undefined) {
    return first.value === second.value;
  }
  return sameKindEqual(left, right);
}

function sameKindEqual(left: Value, right: Value): boolean {
  if (left.type === 'list' || left.type === 'tuple') {
    return sameSequence(left, right);
  }
  if (left.type === 'function') {
    return right.type === 'function' && right.definition === left.definition;
  }
  return sameAtom(left, right);
}

function sameAtom(left: Value, right: Value): boolean {
  if (left.type === 'str') {
    return right.type === 'str' && right.value === left.value;
  }
  return left.type === 'None' && right.type === 'None';
}

function sameSequence(left: Value, right: Value): boolean {
  if (
    (left.type !== 'list' && left.type !== 'tuple') ||
    right.type !== left.type ||
    left.items.length !== right.items.length
  ) {
    return false;
  }
  return left.items.every((item, index) => equal(item, right.items[index]));
}
