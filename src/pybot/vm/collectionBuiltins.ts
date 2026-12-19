import type { Span } from '../ast/nodes';
import type { Conversion } from './conversions';
import { errorAt } from './errors';
import { iterate } from './iteration';
import { mergePairs } from './pairs';
import { fail, ok, type Outcome } from './outcome';
import { textLength } from './text';
import { dictValue, intValue, listValue, tupleValue, typeName, type Value } from './values';
import { rangeLength } from './rangeMath';
import { sortValues } from './sorting';
import { itemCount } from './sizes';

function tooMany(name: string, given: number, span: Span): Outcome<never> {
  return fail(errorAt('TypeError', `${name} expected at most 1 argument, got ${given}`, span));
}

/** `len(x)`: characters of a str, items of a list, tuple, dict or view, and the length of a range. */
export const toLen: Conversion = (args, span) => {
  if (args.length !== 1) {
    const message = `len() takes exactly one argument (${args.length} given)`;
    return fail(errorAt('TypeError', message, span));
  }
  const value = args[0];
  if (value.type === 'str') {
    return ok(intValue(textLength(value.value)));
  }
  if (value.type === 'range') {
    return ok(intValue(rangeLength(value)));
  }
  return value.type === 'list' ||
    value.type === 'tuple' ||
    value.type === 'dict' ||
    value.type === 'view'
    ? ok(intValue(itemCount(value)))
    : fail(errorAt('TypeError', `object of type '${typeName(value)}' has no len()`, span));
};

function fromIterable(name: string, build: (items: readonly Value[]) => Value): Conversion {
  return (args, span) => {
    if (args.length > 1) {
      return tooMany(name, args.length, span);
    }
    if (args.length === 0) {
      return ok(build([]));
    }
    const items = iterate(args[0], span);
    return items.ok ? ok(build(items.value)) : items;
  };
}

/** `list(x)` and `tuple(x)`: the items of any iterable, in order. */
export const toList: Conversion = (args, span) => fromIterable('list', listValue)(args, span);
export const toTuple: Conversion = (args, span) => fromIterable('tuple', tupleValue)(args, span);

/** `dict()`, `dict(other_dict)` and `dict(pairs)`. */
export const toDict: Conversion = (args, span) => {
  if (args.length > 1) {
    return tooMany('dict', args.length, span);
  }
  if (args.length === 0) {
    return ok(dictValue(new Map()));
  }
  const merged = mergePairs(new Map(), args[0], span);
  return merged.ok ? ok(dictValue(merged.value)) : merged;
};

/** `sorted(xs)`: a new list of the items in `<` order, stable; `key=` and `reverse=` come with the ladder. */
export const toSorted: Conversion = (args, span) => {
  if (args.length !== 1) {
    return fail(errorAt('TypeError', `sorted expected 1 argument, got ${args.length}`, span));
  }
  const items = iterate(args[0], span);
  if (!items.ok) {
    return items;
  }
  const sorted = sortValues(items.value, span);
  return sorted.ok ? ok(listValue([...sorted.value])) : sorted;
};
