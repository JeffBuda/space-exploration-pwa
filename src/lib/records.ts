/**
 * Record helpers shared by the engine, hooks and UI.
 *
 * `Record<string, T>` index access is typed as always-present, but ids come from saves,
 * fog-of-war and user input, so a lookup can miss. `lookup` says so in the type.
 */

/** `record[key]`, typed `T | undefined` so callers handle a missing key. */
export function lookup<V>(record: Readonly<Record<string, V>>, key: string): V | undefined {
  return record[key];
}

/** Copy of `record` without `key` (immutable stand-in for `delete record[key]`). */
export function omitKey<V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([entryKey]) => entryKey !== key));
}
