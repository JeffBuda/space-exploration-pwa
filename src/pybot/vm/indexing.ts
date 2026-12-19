import type { Span } from '../ast/nodes';
import { dictKeyOf, withEntry } from './dicts';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { reprText } from './repr';
import { rangeItemAt, rangeLength } from './rangeMath';
import { charAt, textLength } from './text';
import {
  dictValue,
  intValue,
  listValue,
  numericOf,
  strValue,
  typeName,
  type Value,
} from './values';

type Indexed = Extract<Value, { readonly type: 'str' | 'list' | 'tuple' }>;

function lengthOf(container: Indexed): number {
  return container.type === 'str' ? textLength(container.value) : container.items.length;
}

function badIndex(container: Indexed, index: Value, span: Span): Outcome<never> {
  const given = typeName(index);
  const message =
    container.type === 'str'
      ? `string indices must be integers, not '${given}'`
      : `${typeName(container)} indices must be integers or slices, not ${given}`;
  return fail(errorAt('TypeError', message, span));
}

/** The position an int index names (negative counts from the end), or the fault `outOfRange` words as IndexError. */
function position(
  container: Indexed,
  index: Value,
  outOfRange: string,
  span: Span
): Outcome<number> {
  const whole = numericOf(index);
  if (whole === undefined || whole.isFloat) {
    return badIndex(container, index, span);
  }
  const length = lengthOf(container);
  const at = whole.value < 0 ? whole.value + length : whole.value;
  return at < 0 || at >= length ? fail(errorAt('IndexError', outOfRange, span)) : ok(at);
}

function readRange(container: Indexed): string {
  return container.type === 'str'
    ? 'string index out of range'
    : `${container.type} index out of range`;
}

function keyError(key: Value, span: Span): Outcome<never> {
  const text =
    key.type === 'str' ? reprText(key.value) : String(key.type === 'int' ? key.value : '');
  return fail(errorAt('KeyError', text, span));
}

function getEntry(
  entries: ReadonlyMap<string | number, Value>,
  index: Value,
  span: Span
): Outcome<Value> {
  const key = dictKeyOf(index, span);
  if (!key.ok) {
    return key;
  }
  const found = entries.get(key.value);
  return found === undefined ? keyError(index, span) : ok(found);
}

/** `container[index]` for a str, list, tuple or dict. */
export function getItem(container: Value, index: Value, span: Span): Outcome<Value> {
  if (container.type === 'dict') {
    return getEntry(container.entries, index, span);
  }
  if (container.type === 'list' || container.type === 'tuple' || container.type === 'str') {
    const at = position(container, index, readRange(container), span);
    if (!at.ok) {
      return at;
    }
    return ok(
      container.type === 'str'
        ? strValue(charAt(container.value, at.value))
        : container.items[at.value]
    );
  }
  return container.type === 'range'
    ? rangeItem(container, index, span)
    : fail(errorAt('TypeError', `'${typeName(container)}' object is not subscriptable`, span));
}

/** `range[index]`: the int at that position, counted from the end for a negative index. */
function rangeItem(
  range: Extract<Value, { readonly type: 'range' }>,
  index: Value,
  span: Span
): Outcome<Value> {
  const whole = numericOf(index);
  if (whole === undefined || whole.isFloat) {
    const message = `range indices must be integers or slices, not ${typeName(index)}`;
    return fail(errorAt('TypeError', message, span));
  }
  const length = rangeLength(range);
  const at = whole.value < 0 ? whole.value + length : whole.value;
  return at < 0 || at >= length
    ? fail(errorAt('IndexError', 'range object index out of range', span))
    : ok(intValue(rangeItemAt(range, at)));
}

/** The container with `container[index] = value` applied, as a new value; the old one is never changed. */
export function setItem(container: Value, index: Value, value: Value, span: Span): Outcome<Value> {
  if (container.type === 'dict') {
    const key = dictKeyOf(index, span);
    return key.ok ? ok(dictValue(withEntry(container.entries, key.value, value))) : key;
  }
  if (container.type === 'list') {
    const at = position(container, index, 'list assignment index out of range', span);
    return at.ok
      ? ok(listValue(container.items.map((item, i) => (i === at.value ? value : item))))
      : at;
  }
  const message = `'${typeName(container)}' object does not support item assignment`;
  return fail(errorAt('TypeError', message, span));
}
