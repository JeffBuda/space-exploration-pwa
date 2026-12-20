import {
  boolValue,
  dictValue,
  floatValue,
  intValue,
  listValue,
  NONE,
  recordValue,
  strValue,
  type Value,
} from '../vm/values';

/** The named fields of one host record, in API.md order. */
export type Fields = Readonly<Record<string, Value>>;

export function recordOf(name: string, fields: Fields): Value {
  return recordValue(name, new Map(Object.entries(fields)));
}

/** A value that may be absent: None when it is null or undefined, otherwise what `build` makes of it. */
export function optionalOf<T>(item: T | null | undefined, build: (item: T) => Value): Value {
  return item === null || item === undefined ? NONE : build(item);
}

export function listOf<T>(items: readonly T[], build: (item: T) => Value): Value {
  return listValue(items.map(build));
}

export function stringsOf(items: readonly string[]): Value {
  return listOf(items, strValue);
}

export function intsOf(items: readonly number[]): Value {
  return listOf(items, intValue);
}

/** A dict of counts keyed by name: `cargo`, `stock`. */
export function countsOf(counts: Readonly<Record<string, number>>): Value {
  return dictValue(
    new Map(
      Object.entries(counts).map(
        ([key, amount]: readonly [string, number]) => [key, intValue(amount)] as const
      )
    )
  );
}

/** Whole counts and credits are int. */
export function count(value: number): Value {
  return intValue(value);
}

/** Energy and seconds are float, as the engine keeps them (SPEC.md section 7). */
export function real(value: number): Value {
  return floatValue(value);
}

export function flag(value: boolean): Value {
  return boolValue(value);
}

export function text(value: string): Value {
  return strValue(value);
}
