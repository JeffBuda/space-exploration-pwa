import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { floatValue, intValue, numericOf, typeName, type Value } from './values';
import type { Conversion } from './conversions';

/** `abs(x)` of a number: an int stays an int (a bool gives 1), a float stays a float. */
export const toAbs: Conversion = (args, span): Outcome<Value> => {
  if (args.length !== 1) {
    return fail(
      errorAt('TypeError', `abs() takes exactly one argument (${args.length} given)`, span)
    );
  }
  const numeric = numericOf(args[0]);
  if (numeric === undefined) {
    const message = `bad operand type for abs(): '${typeName(args[0])}'`;
    return fail(errorAt('TypeError', message, span));
  }
  return ok(
    numeric.isFloat ? floatValue(Math.abs(numeric.value)) : intValue(Math.abs(numeric.value))
  );
};
