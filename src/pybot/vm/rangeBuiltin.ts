import type { Span } from '../ast/nodes';
import type { Conversion } from './conversions';
import { errorAt } from './errors';
import { collect, fail, ok, type Outcome } from './outcome';
import { numericOf, rangeValue, typeName, type Value } from './values';

/** One argument of `range`: an int or a bool. A float is refused, as in CPython. */
function integerArgument(value: Value, span: Span): Outcome<number> {
  const numeric = numericOf(value);
  if (numeric === undefined || numeric.isFloat) {
    const message = `'${typeName(value)}' object cannot be interpreted as an integer`;
    return fail(errorAt('TypeError', message, span));
  }
  return ok(numeric.value);
}

/** `range(stop)`, `range(start, stop)` and `range(start, stop, step)`: a range object, which builds no list. */
export const toRange: Conversion = (args, span) => {
  if (args.length === 0 || args.length > 3) {
    const message =
      args.length === 0
        ? 'range expected at least 1 argument, got 0'
        : `range expected at most 3 arguments, got ${args.length}`;
    return fail(errorAt('TypeError', message, span));
  }
  const numbers = collect(args.map((arg) => integerArgument(arg, span)));
  if (!numbers.ok) {
    return numbers;
  }
  const [start, stop, step] =
    numbers.value.length === 1
      ? [0, numbers.value[0], 1]
      : [numbers.value[0], numbers.value[1], numbers.value[2] ?? 1];
  return step === 0
    ? fail(errorAt('ValueError', 'range() arg 3 must not be zero', span))
    : ok(rangeValue(start, stop, step));
};
