import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { entryList } from './dicts';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { compareText } from './text';
import { rangeLength } from './rangeMath';
import { numericOf, typeName, type DictEntries, type Value } from './values';

/**
 * `unknown` is a nan met inside a collection, where Python's answer depends on object identity that PyBot cannot see,
 * or a nest deeper than the limit.
 */
export type Equality = boolean | 'unknown';

/** Python compares the items of two collections one pair at a time; one unequal pair settles it. */
function allEqual(pairs: readonly (readonly [Value, Value])[], depth: number): Equality {
  const results = pairs.map(([left, right]) => equalityOf(left, right, depth + 1));
  if (results.includes(false)) {
    return false;
  }
  return results.includes('unknown') ? 'unknown' : true;
}

function sameItems(left: readonly Value[], right: readonly Value[], depth: number): Equality {
  return left.length === right.length
    ? allEqual(
        left.map((item, index) => [item, right[index]] as const),
        depth
      )
    : false;
}

function sameKeys(left: DictEntries, right: DictEntries): boolean {
  return left.size === right.size && [...left.keys()].every((key) => right.has(key));
}

function sameEntries(left: DictEntries, right: DictEntries, depth: number): Equality {
  if (!sameKeys(left, right)) {
    return false;
  }
  const pairs = entryList(left).flatMap(([key, value]): readonly (readonly [Value, Value])[] => {
    const other = right.get(key);
    return other === undefined ? [] : [[value, other]];
  });
  return allEqual(pairs, depth);
}

/** Keys views and items views compare as sets; a values view has no equality of its own, so only the same object equals itself. */
function sameViews(left: Value, right: Value, depth: number): Equality {
  if (
    left.type !== 'view' ||
    right.type !== 'view' ||
    left.kind === 'values' ||
    right.kind === 'values'
  ) {
    return left === right;
  }
  if (left.kind !== right.kind) {
    return left.entries.size === 0 && right.entries.size === 0;
  }
  return left.kind === 'keys'
    ? sameKeys(left.entries, right.entries)
    : sameEntries(left.entries, right.entries, depth);
}

type SameKind = (left: Value, right: Value, depth: number) => Equality;

const sameSequence: SameKind = (left, right, depth) =>
  (left.type === 'list' || left.type === 'tuple') && right.type === left.type
    ? sameItems(left.items, right.items, depth)
    : false;

/** Two ranges are equal when they hold the same items: an empty range equals any empty one, a single item decides by value. */
function sameRange(left: Value, right: Value): boolean {
  if (left.type !== 'range' || right.type !== 'range') {
    return false;
  }
  const length = rangeLength(left);
  if (length !== rangeLength(right)) {
    return false;
  }
  return length === 0 || (left.start === right.start && (length === 1 || left.step === right.step));
}

/** Equality of two values that are not both numbers, by the left value's type. */
const SAME_KIND: Readonly<Record<Value['type'], SameKind>> = Object.freeze({
  None: (_left, right) => right.type === 'None',
  bool: () => false,
  int: () => false,
  float: () => false,
  str: (left, right) => left.type === 'str' && right.type === 'str' && left.value === right.value,
  list: sameSequence,
  tuple: sameSequence,
  dict: (left, right, depth) =>
    left.type === 'dict' && right.type === 'dict'
      ? sameEntries(left.entries, right.entries, depth)
      : false,
  view: sameViews,
  function: (left, right) =>
    left.type === 'function' && right.type === 'function' && right.definition === left.definition,
  lambda: (left, right) => left === right,
  builtin: (left, right) =>
    left.type === 'builtin' && right.type === 'builtin' && right.name === left.name,
  range: (left, right) => sameRange(left, right),
  iterator: () => false,
  command: () => false,
  module: (left, right) =>
    left.type === 'module' && right.type === 'module' && right.name === left.name,
  record: (left, right, depth) =>
    left.type === 'record' && right.type === 'record' && right.name === left.name
      ? sameEntries(left.fields, right.fields, depth)
      : false,
});

function numbersEqual(first: number, second: number, depth: number): Equality {
  const bothNan = Number.isNaN(first) && Number.isNaN(second);
  return depth > 0 && bothNan ? 'unknown' : first === second;
}

/**
 * Python's `==`; `depth` is 0 for the operands themselves and counts the collections entered below them. Numbers
 * compare by value across int, float and bool. Inside a collection an item that is the very same object counts as
 * equal first, as in CPython, which makes `[nan] == [nan]` depend on identity: two nans met there are `unknown`, and
 * the caller faults rather than guess. A nest deeper than the limit is `unknown` too.
 */
export function equalityOf(left: Value, right: Value, depth: number): Equality {
  if (depth > PYBOT_LIMITS.maxNesting) {
    return 'unknown';
  }
  if (depth > 0 && left === right) {
    return true;
  }
  const first = numericOf(left);
  const second = numericOf(right);
  if (first !== undefined && second !== undefined) {
    return numbersEqual(first.value, second.value, depth);
  }
  return SAME_KIND[left.type](left, right, depth);
}

function nanInCollection(span: Span): Outcome<never> {
  return fail(
    errorAt(
      'NotYetSupported',
      'PyBot cannot tell whether a nan inside a collection is the same nan',
      span
    )
  );
}

/** `left == right` as a fault-aware answer. */
export function equalOutcome(left: Value, right: Value, span: Span): Outcome<boolean> {
  const answer = equalityOf(left, right, 0);
  return answer === 'unknown' ? nanInCollection(span) : ok(answer);
}

/** An item compared with the items of a collection: true on the first match, unknown if a nan could have matched. */
export function matchesAny(item: Value, items: readonly Value[], span: Span): Outcome<boolean> {
  const answers = items.map((other) => equalityOf(other, item, 1));
  if (answers.includes(true)) {
    return ok(true);
  }
  return answers.includes('unknown') ? nanInCollection(span) : ok(false);
}

function unorderable(symbol: string, left: Value, right: Value, span: Span): Outcome<never> {
  const message = `'${symbol}' not supported between instances of '${typeName(left)}' and '${typeName(right)}'`;
  return fail(errorAt('TypeError', message, span));
}

interface OrderContext {
  readonly symbol: string;
  readonly span: Span;
  readonly depth: number;
}

function orderItems(
  left: readonly Value[],
  right: readonly Value[],
  context: OrderContext
): Outcome<number> {
  const shared = Math.min(left.length, right.length);
  const answers = Array.from({ length: shared }, (_, index) =>
    equalityOf(left[index], right[index], context.depth + 1)
  );
  const differing = answers.findIndex((answer) => answer !== true);
  if (differing === -1) {
    return ok(Math.sign(left.length - right.length));
  }
  if (answers[differing] === 'unknown') {
    return nanInCollection(context.span);
  }
  return orderAt(left[differing], right[differing], { ...context, depth: context.depth + 1 });
}

function numberSign(x: number, y: number): number {
  if (x < y) {
    return -1;
  }
  if (x > y) {
    return 1;
  }
  return x === y ? 0 : Number.NaN;
}

function orderSequences(left: Value, right: Value, context: OrderContext): Outcome<number> {
  if ((left.type === 'list' || left.type === 'tuple') && right.type === left.type) {
    return orderItems(left.items, right.items, context);
  }
  return unorderable(context.symbol, left, right, context.span);
}

function orderAt(left: Value, right: Value, context: OrderContext): Outcome<number> {
  const first = numericOf(left);
  const second = numericOf(right);
  if (first !== undefined && second !== undefined) {
    return ok(numberSign(first.value, second.value));
  }
  if (left.type === 'str' && right.type === 'str') {
    return ok(compareText(left.value, right.value));
  }
  return orderSequences(left, right, context);
}

/**
 * The sign of `left` against `right` for `< <= > >=`: -1, 0 or 1, or NaN when a nan makes them unordered. Strings
 * order by code point; lists and tuples order item by item at the first item that differs.
 */
export function orderOf(left: Value, right: Value, symbol: string, span: Span): Outcome<number> {
  return orderAt(left, right, { symbol, span, depth: 0 });
}
