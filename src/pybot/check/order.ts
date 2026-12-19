/**
 * A sorted copy of `items`, built by inserting each item before the first item it orders before. Equal items keep
 * their order. The PyBot core does not call `Array#sort`, which mutates, so the ordering is built from copies.
 */
export function sortedBy<T>(
  items: readonly T[],
  compare: (first: T, second: T) => number
): readonly T[] {
  return items.reduce<readonly T[]>((sorted, item) => insertBefore(sorted, item, compare), []);
}

function insertBefore<T>(
  sorted: readonly T[],
  item: T,
  compare: (first: T, second: T) => number
): readonly T[] {
  const index = sorted.findIndex((other) => compare(item, other) < 0);
  return index < 0 ? [...sorted, item] : [...sorted.slice(0, index), item, ...sorted.slice(index)];
}
