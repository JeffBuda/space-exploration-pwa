/** Copy of `record` without `key` (immutable stand-in for `delete record[key]`). */
export function omitKey<V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([entryKey]) => entryKey !== key));
}
