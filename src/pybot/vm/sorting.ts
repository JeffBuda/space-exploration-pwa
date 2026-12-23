import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { orderOf } from './comparison';
import { errorAt, type PyError } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { numericOf, type Value } from './values';

/** True for a nan anywhere inside the value; a nest deeper than the limit counts, because it cannot be ordered either. */
function holdsNan(value: Value, depth: number): boolean {
  const numeric = numericOf(value);
  if (numeric !== undefined) {
    return Number.isNaN(numeric.value);
  }
  if (value.type !== 'list' && value.type !== 'tuple') {
    return false;
  }
  return depth >= PYBOT_LIMITS.maxNesting || value.items.some((item) => holdsNan(item, depth + 1));
}

/** A value paired with its sort key so `sorted(..., key=..., reverse=...)` stays stable. */
export interface KeyedItem {
  readonly key: Value;
  readonly item: Value;
}

/** A pair's order as a sort comparator wants it; a pair Python cannot order counts as a tie and is reported afterwards. */
function comparator(left: Value, right: Value, reverse: boolean): number {
  const before = orderOf(left, right, '<', EMPTY_SPAN);
  if (before.ok && before.value < 0) {
    return reverse ? 1 : -1;
  }
  const after = orderOf(right, left, '<', EMPTY_SPAN);
  if (after.ok && after.value < 0) {
    return reverse ? -1 : 1;
  }
  return 0;
}

const EMPTY_SPAN: Span = Object.freeze({ line: 0, col: 0, endLine: 0, endCol: 0 });

/** The first neighbouring pair in the sorted result that cannot be ordered, as the TypeError Python would raise. */
function firstUnorderable(
  sorted: readonly KeyedItem[],
  reverse: boolean,
  span: Span
): Outcome<null> {
  const faults = sorted.slice(1).flatMap((entry, index): readonly PyError[] => {
    const first = reverse ? sorted[index].key : entry.key;
    const second = reverse ? entry.key : sorted[index].key;
    const order = orderOf(first, second, '<', span);
    return order.ok ? [] : [order.error];
  });
  return faults.length === 0 ? ok(null) : fail(faults[0]);
}

/** The first index in the sorted `items[bounds.low:bounds.high]` whose key is not before `entry.key`. */
interface SearchBounds {
  readonly low: number;
  readonly high: number;
  readonly reverse: boolean;
}

function lowerBound(items: readonly KeyedItem[], entry: KeyedItem, bounds: SearchBounds): number {
  if (bounds.low >= bounds.high) {
    return bounds.low;
  }
  const middle = (bounds.low + bounds.high) >> 1;
  return comparator(items[middle].key, entry.key, bounds.reverse) < 0
    ? lowerBound(items, entry, { ...bounds, low: middle + 1 })
    : lowerBound(items, entry, { ...bounds, high: middle });
}

/** Each value replaced by the largest value up to and including it; a tie-only comparator can make cuts step back. */
function runningMax(values: readonly number[]): readonly number[] {
  if (values.length <= 1) {
    return values;
  }
  const middle = values.length >> 1;
  const first = runningMax(values.slice(0, middle));
  const floor = first[first.length - 1];
  return [...first, ...runningMax(values.slice(middle)).map((value) => Math.max(value, floor))];
}

/** Merges two sorted runs; an item of `left` goes before equal items of `right`, which keeps the sort stable. */
function merge(
  left: readonly KeyedItem[],
  right: readonly KeyedItem[],
  reverse: boolean
): readonly KeyedItem[] {
  if (left.length === 0) {
    return right;
  }
  const cuts = runningMax(
    left.map((entry) => lowerBound(right, entry, { low: 0, high: right.length, reverse }))
  );
  const body = left.flatMap((entry, at): readonly KeyedItem[] => [
    ...right.slice(at === 0 ? 0 : cuts[at - 1], cuts[at]),
    entry,
  ]);
  return [...body, ...right.slice(cuts[cuts.length - 1])];
}

function mergeSort(items: readonly KeyedItem[], reverse: boolean): readonly KeyedItem[] {
  if (items.length <= 1) {
    return items;
  }
  const middle = items.length >> 1;
  return merge(
    mergeSort(items.slice(0, middle), reverse),
    mergeSort(items.slice(middle), reverse),
    reverse
  );
}

/**
 * A stable sort of keyed items (supporting `key=` and `reverse=`), preserving original order on equal keys
 * even when `reverse=True`, matching CPython's Timsort stability.
 */
export function sortKeyedItems(
  entries: readonly KeyedItem[],
  reverse: boolean,
  span: Span
): Outcome<readonly Value[]> {
  if (entries.some((entry) => holdsNan(entry.key, 0))) {
    return fail(
      errorAt(
        'NotYetSupported',
        'PyBot cannot sort a list that holds a nan or nests lists too deeply',
        span
      )
    );
  }
  const sorted = mergeSort(entries, reverse);
  const checked = firstUnorderable(sorted, reverse, span);
  return checked.ok ? ok(sorted.map((entry) => entry.item)) : checked;
}
