function merge<T>(
  left: readonly T[],
  right: readonly T[],
  compare: (a: T, b: T) => number
): readonly T[] {
  const [lHead, ...lTail] = left;
  const [rHead, ...rTail] = right;
  if (lHead === undefined) return right;
  if (rHead === undefined) return left;
  return compare(lHead, rHead) <= 0
    ? [lHead, ...merge(lTail, right, compare)]
    : [rHead, ...merge(left, rTail, compare)];
}

/** Pure functional merge sort with zero in-place mutation (QUALITY.md). */
export function sortedBy<T>(items: readonly T[], compare: (a: T, b: T) => number): readonly T[] {
  if (items.length <= 1) return items;
  const mid = Math.floor(items.length / 2);
  return merge(
    sortedBy(items.slice(0, mid), compare),
    sortedBy(items.slice(mid), compare),
    compare
  );
}
