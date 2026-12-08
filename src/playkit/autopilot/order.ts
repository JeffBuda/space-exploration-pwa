/** A sorted copy (stable). The playkit lint rules ban in-place `sort`, and ES2020 has no `toSorted`. */
export function sortedBy<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  return items.reduce<T[]>((sorted, item) => {
    const at = sorted.findIndex((existing) => compare(item, existing) < 0);
    return at < 0 ? [...sorted, item] : [...sorted.slice(0, at), item, ...sorted.slice(at)];
  }, []);
}
