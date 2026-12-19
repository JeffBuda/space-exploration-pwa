import type { Span } from '../ast/nodes';
import type { Conversion } from './conversions';
import { errorAt } from './errors';
import { iterate } from './iteration';
import { intResult } from './numericOperations';
import { collect, fail, ok, type Outcome } from './outcome';
import {
  iteratorValue,
  numericOf,
  tupleValue,
  typeName,
  type IteratorName,
  type Value,
} from './values';

/** The start of `enumerate(xs, start)`: an int or a bool, as Python takes it. */
function startOf(args: readonly Value[], span: Span): Outcome<number> {
  if (args.length < 2) {
    return ok(0);
  }
  const numeric = numericOf(args[1]);
  return numeric === undefined || numeric.isFloat
    ? fail(
        errorAt(
          'TypeError',
          `'${typeName(args[1])}' object cannot be interpreted as an integer`,
          span
        )
      )
    : ok(numeric.value);
}

/** `enumerate(xs, start=0)`: (index, item) tuples, from one iterator that can be read once. */
export const toEnumerate: Conversion = (args, span) => {
  if (args.length === 0 || args.length > 2) {
    const message =
      args.length === 0
        ? "enumerate() missing required argument 'iterable' (pos 1)"
        : `enumerate() takes at most 2 arguments (${args.length} given)`;
    return fail(errorAt('TypeError', message, span));
  }
  const items = iterate(args[0], span);
  if (!items.ok) {
    return items;
  }
  const start = startOf(args, span);
  if (!start.ok) {
    return start;
  }
  const pairs = collect(items.value.map((item, index) => pairAt(start.value + index, item, span)));
  return pairs.ok ? ok(iteratorValue('enumerate', pairs.value)) : pairs;
};

function pairAt(index: number, item: Value, span: Span): Outcome<Value> {
  const number = intResult(index, span);
  return number.ok ? ok(tupleValue([number.value, item])) : number;
}

/** `zip(*xs)`: tuples of the items at the same position, stopping at the shortest iterable. */
export const toZip: Conversion = (args, span) => {
  const lists = collect(args.map((arg) => iterate(arg, span)));
  if (!lists.ok) {
    return lists;
  }
  const length = lists.value.length === 0 ? 0 : Math.min(...lists.value.map((list) => list.length));
  const tuples = Array.from({ length }, (_, index) =>
    tupleValue(lists.value.map((list) => list[index]))
  );
  return ok(iteratorValue('zip', tuples));
};

/** The Python type name of `reversed(x)`, which CPython gives per source type. */
function reversedName(value: Value): IteratorName {
  if (value.type === 'list') {
    return 'list_reverseiterator';
  }
  return value.type === 'range' ? 'range_iterator' : 'reversed';
}

const REVERSIBLE: readonly Value['type'][] = Object.freeze([
  'list',
  'tuple',
  'str',
  'range',
  'dict',
  'view',
]);

/** The items in reverse order, as a new array. */
const backwards = (items: readonly Value[]): readonly Value[] =>
  items.map((_, index) => items[items.length - 1 - index]);

/** `reversed(x)` for a sequence, a range or a dict: its items backwards, from one iterator that can be read once. */
export const toReversed: Conversion = (args, span) => {
  if (args.length !== 1) {
    return fail(errorAt('TypeError', `reversed expected 1 argument, got ${args.length}`, span));
  }
  const [value] = args;
  if (!REVERSIBLE.includes(value.type)) {
    return fail(errorAt('TypeError', `'${typeName(value)}' object is not reversible`, span));
  }
  const items = iterate(value, span);
  return items.ok ? ok(iteratorValue(reversedName(value), backwards(items.value))) : items;
};
