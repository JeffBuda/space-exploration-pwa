import type { Span } from '../ast/nodes';
import { matchesAny } from './comparison';
import { dictKeyOf, viewItems } from './dicts';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { rangeHolds } from './rangeMath';
import { numericOf, typeName, type DictEntries, type Value } from './values';

function inText(item: Value, text: string, span: Span): Outcome<boolean> {
  return item.type === 'str'
    ? ok(text.includes(item.value))
    : fail(
        errorAt(
          'TypeError',
          `'in <string>' requires string as left operand, not ${typeName(item)}`,
          span
        )
      );
}

function inKeys(item: Value, entries: DictEntries, span: Span): Outcome<boolean> {
  const key = dictKeyOf(item, span);
  return key.ok ? ok(entries.has(key.value)) : key;
}

function inItems(item: Value, entries: DictEntries, span: Span): Outcome<boolean> {
  if (item.type !== 'tuple' || item.items.length !== 2) {
    return ok(false);
  }
  const [name, value] = item.items;
  const key = dictKeyOf(name, span);
  if (!key.ok) {
    return key;
  }
  const found = entries.get(key.value);
  return found === undefined ? ok(false) : matchesAny(value, [found], span);
}

/** `item in container` for a str, list, tuple, dict or view (Python's `in`, with nan treated as in `equalityOf`). */
export function contains(container: Value, item: Value, span: Span): Outcome<boolean> {
  if (container.type === 'str') {
    return inText(item, container.value, span);
  }
  if (container.type === 'list' || container.type === 'tuple') {
    return matchesAny(item, container.items, span);
  }
  if (container.type === 'dict') {
    return inKeys(item, container.entries, span);
  }
  if (container.type === 'view') {
    return inView(container, item, span);
  }
  if (container.type === 'range') {
    return ok(inRange(container, item));
  }
  const message = `argument of type '${typeName(container)}' is not iterable`;
  return fail(errorAt('TypeError', message, span));
}

/**
 * A range holds the integers of its arithmetic progression, and a float equal to one of them (CPython compares by ==).
 * Any other value, nan included, is not in it.
 */
function inRange(range: Extract<Value, { readonly type: 'range' }>, item: Value): boolean {
  const numeric = numericOf(item);
  if (numeric === undefined || !Number.isInteger(numeric.value)) {
    return false;
  }
  return rangeHolds(range, numeric.value);
}

function inView(
  view: Extract<Value, { readonly type: 'view' }>,
  item: Value,
  span: Span
): Outcome<boolean> {
  if (view.kind === 'keys') {
    return inKeys(item, view.entries, span);
  }
  if (view.kind === 'items') {
    return inItems(item, view.entries, span);
  }
  return matchesAny(item, viewItems('values', view.entries), span);
}
