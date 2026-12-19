import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import {
  keyValue,
  tupleValue,
  typeName,
  type DictEntries,
  type DictKey,
  type Value,
  type ViewKind,
} from './values';

/**
 * The key a value stands for. A list, dict or view is unhashable in Python too (TypeError). A float, bool, None or
 * tuple key works in Python, where `1`, `1.0` and `True` are one key, so PyBot refuses it instead (PB-136).
 */
export function dictKeyOf(value: Value, span: Span): Outcome<DictKey> {
  if (value.type === 'str' || value.type === 'int') {
    return ok(value.value);
  }
  if (value.type === 'list' || value.type === 'dict' || value.type === 'view') {
    return fail(errorAt('TypeError', `unhashable type: '${typeName(value)}'`, span));
  }
  return fail(
    errorAt(
      'NotYetSupported',
      `PyBot dictionary keys must be str or int, not '${typeName(value)}'`,
      span
    )
  );
}

/** A new dict with one entry set. An existing key keeps its place, as in Python; a new key goes last. */
export function withEntry(entries: DictEntries, key: DictKey, value: Value): DictEntries {
  return new Map([...entries, [key, value]]);
}

/** The entries as a read-only list of [key, value] pairs, which lets callbacks destructure them. */
export function entryList(entries: DictEntries): readonly (readonly [DictKey, Value])[] {
  return [...entries];
}

export function withoutEntry(entries: DictEntries, key: DictKey): DictEntries {
  return new Map(entryList(entries).filter(([existing]) => existing !== key));
}

/** A dict's entries as key values and values, in insertion order. */
export function entryPairs(entries: DictEntries): readonly (readonly [Value, Value])[] {
  return entryList(entries).map(([key, value]) => [keyValue(key), value] as const);
}

/** What iterating a dict or one of its views yields. */
export function viewItems(kind: ViewKind, entries: DictEntries): readonly Value[] {
  const pairs = entryPairs(entries);
  if (kind === 'keys') {
    return pairs.map(([key]) => key);
  }
  return kind === 'values'
    ? pairs.map(([, value]) => value)
    : pairs.map(([key, value]) => tupleValue([key, value]));
}
