import type { Span } from '../ast/nodes';
import type { Conversion } from './conversions';
import { errorAt } from './errors';
import { iterate } from './iteration';
import { fail, ok, type Outcome } from './outcome';
import { boolValue, truthy, type Value } from './values';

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
