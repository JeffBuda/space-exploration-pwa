/**
 * Record helpers shared by the engine, hooks and UI.
 *
 * `Record<string, T>` index access is typed as always-present, but ids come from saves,
 * fog-of-war and user input, so a lookup can miss. `lookup` says so in the type.
 */

/**
 * `record[key]` for an own key only, typed `T | undefined`: a key such as `constructor` must not
 * resolve through the prototype, so a hostile id can never reach an inherited value.
 */
export function lookup<V>(record: Readonly<Record<string, V>>, key: string): V | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

/** True for a plain object payload: a hostile action may carry null, a primitive or nothing. */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Copy of `record` without `key` (immutable stand-in for `delete record[key]`). */
export function omitKey<V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([entryKey]) => entryKey !== key));
}
