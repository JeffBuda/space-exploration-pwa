import type { CompareOperator, Span } from '../ast/nodes';
import type { Conversion } from './conversions';
import { compareOperation } from './operators';
import { errorAt } from './errors';
import { iterate } from './iteration';
import { fail, ok, type Outcome } from './outcome';
import { boolValue, truthy, type Value } from './values';

/** The items `min` and `max` compare: one iterable, or the arguments themselves. */
function candidates(name: string, args: readonly Value[], span: Span): Outcome<readonly Value[]> {
  if (args.length === 0) {
    return fail(errorAt('TypeError', `${name} expected at least 1 argument, got 0`, span));
  }
  if (args.length > 1) {
    return ok(args);
  }
  const items = iterate(args[0], span);
  if (!items.ok) {
    return items;
  }
  return items.value.length === 0
    ? fail(errorAt('ValueError', `${name}() iterable argument is empty`, span))
    : items;
}

/** Keeps the candidate that `better` prefers over the best so far; a tie keeps the earlier one, as in CPython. */
function extreme(
  name: string,
  preferred: CompareOperator,
  args: readonly Value[],
  span: Span
): Outcome<Value> {
  const items = candidates(name, args, span);
  if (!items.ok) {
    return items;
  }
  const [first, ...rest] = items.value;
  return rest.reduce<Outcome<Value>>((best, item) => {
    if (!best.ok) {
      return best;
    }
    const beats = compareOperation(preferred, item, best.value, span);
    return beats.ok ? ok(beats.value ? item : best.value) : beats;
  }, ok(first));
}

/** `min(...)`: the smallest item by `<`. */
export const toMin: Conversion = (args, span) => extreme('min', 'Lt', args, span);

/** `max(...)`: the largest item by `>`. */
export const toMax: Conversion = (args, span) => extreme('max', 'Gt', args, span);

function oneIterable(name: string, args: readonly Value[], span: Span): Outcome<readonly Value[]> {
  if (args.length !== 1) {
    return fail(
      errorAt('TypeError', `${name}() takes exactly one argument (${args.length} given)`, span)
    );
  }
  return iterate(args[0], span);
}

/** `any(xs)`: true when one item is truthy. */
export const toAny: Conversion = (args, span) => {
  const items = oneIterable('any', args, span);
  return items.ok ? ok(boolValue(items.value.some(truthy))) : items;
};

/** `all(xs)`: true when every item is truthy, and true for an empty iterable. */
export const toAll: Conversion = (args, span) => {
  const items = oneIterable('all', args, span);
  return items.ok ? ok(boolValue(items.value.every(truthy))) : items;
};
