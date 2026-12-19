import type { Span } from '../ast/nodes';
import { equalityOf } from './comparison';
import { errorAt } from './errors';
import { iterate } from './iteration';
import {
  arityError,
  clampIndex,
  intArgument,
  mutated,
  plain,
  updates,
  type Method,
  type MethodResult,
} from './methodTypes';
import { both, fail, ok, type Outcome } from './outcome';
import { reprValue } from './repr';
import { sortValues } from './sorting';
import { intValue, listValue, type Value } from './values';

type ListValue = Extract<Value, { readonly type: 'list' }>;
type ListMethod = Method<ListValue>;

function withArity(
  name: string,
  bounds: readonly [number, number],
  run: (items: readonly Value[], args: readonly Value[], span: Span) => Outcome<MethodResult>
): ListMethod {
  return (receiver, args, span) => {
    const wrong = arityError(`list.${name}`, args.length, bounds, span);
    return wrong === undefined ? run(receiver.items, args, span) : fail(wrong);
  };
}

const append = (): ListMethod =>
  withArity('append', [1, 1], (items, args) => updates(listValue([...items, args[0]])));

const extend = (): ListMethod =>
  withArity('extend', [1, 1], (items, args, span) => {
    const added = iterate(args[0], span);
    return added.ok ? updates(listValue([...items, ...added.value])) : added;
  });

const insert = (): ListMethod =>
  withArity('insert', [2, 2], (items, args, span) => {
    const at = intArgument(args[0], span);
    if (!at.ok) {
      return at;
    }
    const where = clampIndex(at.value, items.length);
    return updates(listValue([...items.slice(0, where), args[1], ...items.slice(where)]));
  });

const pop = (): ListMethod =>
  withArity('pop', [0, 1], (items, args, span) => {
    const at = args.length === 0 ? ok(-1) : intArgument(args[0], span);
    if (!at.ok) {
      return at;
    }
    const where = at.value < 0 ? at.value + items.length : at.value;
    if (items.length === 0 || where < 0 || where >= items.length) {
      const message = items.length === 0 ? 'pop from empty list' : 'pop index out of range';
      return fail(errorAt('IndexError', message, span));
    }
    return mutated(items[where], listValue(items.filter((_, index) => index !== where)));
  });

/** The first position in `items[start:stop]` that equals `item`, -1 for none; a nan pair is a fault (see equalityOf). */
function findItem(
  items: readonly Value[],
  item: Value,
  window: readonly [number, number],
  span: Span
): Outcome<number> {
  const [start, stop] = window;
  const answers = items.map((other) => equalityOf(other, item, 1));
  const at = answers.findIndex(
    (answer, index) => answer !== false && index >= start && index < stop
  );
  if (at !== -1 && answers[at] === 'unknown') {
    return fail(
      errorAt('NotYetSupported', 'PyBot cannot tell whether a nan in a list is the same nan', span)
    );
  }
  return ok(at);
}

function notInList(item: Value, span: Span): Outcome<never> {
  return fail(errorAt('ValueError', `${reprValue(item) ?? 'the value'} is not in list`, span));
}

const remove = (): ListMethod =>
  withArity('remove', [1, 1], (items, args, span) => {
    const at = findItem(items, args[0], [0, items.length], span);
    if (!at.ok) {
      return at;
    }
    return at.value === -1
      ? notInList(args[0], span)
      : updates(listValue(items.filter((_, index) => index !== at.value)));
  });

const index = (): ListMethod =>
  withArity('index', [1, 3], (items, args, span) => {
    const bounds = both(
      args.length > 1 ? intArgument(args[1], span) : ok(0),
      args.length > 2 ? intArgument(args[2], span) : ok(items.length)
    );
    if (!bounds.ok) {
      return bounds;
    }
    const window = [
      clampIndex(bounds.value[0], items.length),
      clampIndex(bounds.value[1], items.length),
    ] as const;
    const at = findItem(items, args[0], window, span);
    if (!at.ok) {
      return at;
    }
    return at.value === -1 ? notInList(args[0], span) : plain(intValue(at.value));
  });

const count = (): ListMethod =>
  withArity('count', [1, 1], (items, args, span) => {
    const answers = items.map((other) => equalityOf(other, args[0], 1));
    return answers.includes('unknown')
      ? fail(
          errorAt(
            'NotYetSupported',
            'PyBot cannot tell whether a nan in a list is the same nan',
            span
          )
        )
      : plain(intValue(answers.filter((answer) => answer === true).length));
  });

const sort = (): ListMethod =>
  withArity('sort', [0, 0], (items, _args, span) => {
    const sorted = sortValues(items, span);
    return sorted.ok ? updates(listValue(sorted.value)) : sorted;
  });

const reverse = (): ListMethod =>
  withArity('reverse', [0, 0], (items) =>
    updates(listValue(items.map((_, at) => items[items.length - 1 - at])))
  );

/** The list methods PyBot runs (PB-050), by Python name. `sort()` takes no key until the ladder (LANGUAGE.md section 10). */
export const LIST_METHODS: Readonly<Record<string, ListMethod>> = Object.freeze({
  append: append(),
  extend: extend(),
  insert: insert(),
  pop: pop(),
  remove: remove(),
  index: index(),
  count: count(),
  sort: sort(),
  reverse: reverse(),
});
