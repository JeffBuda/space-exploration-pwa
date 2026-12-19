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

/** A pair's order as a sort comparator wants it; a pair Python cannot order counts as a tie and is reported afterwards. */
function comparator(left: Value, right: Value): number {
  const before = orderOf(left, right, '<', EMPTY_SPAN);
  if (before.ok && before.value < 0) {
    return -1;
  }
  const after = orderOf(right, left, '<', EMPTY_SPAN);
  return after.ok && after.value < 0 ? 1 : 0;
}

const EMPTY_SPAN: Span = Object.freeze({ line: 0, col: 0, endLine: 0, endCol: 0 });

/** The first neighbouring pair in the sorted result that cannot be ordered, as the TypeError Python would raise. */
function firstUnorderable(sorted: readonly Value[], span: Span): Outcome<null> {
  const faults = sorted.slice(1).flatMap((item, index): readonly PyError[] => {
    const order = orderOf(item, sorted[index], '<', span);
    return order.ok ? [] : [order.error];
  });
  return faults.length === 0 ? ok(null) : fail(faults[0]);
}

/** The first index in the sorted `items[low:high]` whose value is not before `item`. */
function lowerBound(items: readonly Value[], item: Value, low: number, high: number): number {
  if (low >= high) {
    return low;
  }
  const middle = (low + high) >> 1;
  return comparator(items[middle], item) < 0
    ? lowerBound(items, item, middle + 1, high)
    : lowerBound(items, item, low, middle);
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
function merge(left: readonly Value[], right: readonly Value[]): readonly Value[] {
  if (left.length === 0) {
    return right;
  }
  const cuts = runningMax(left.map((item) => lowerBound(right, item, 0, right.length)));
  const body = left.flatMap((item, at): readonly Value[] => [
    ...right.slice(at === 0 ? 0 : cuts[at - 1], cuts[at]),
    item,
  ]);
  return [...body, ...right.slice(cuts[cuts.length - 1])];
}

function mergeSort(items: readonly Value[]): readonly Value[] {
  if (items.length <= 1) {
    return items;
  }
  const middle = items.length >> 1;
  return merge(mergeSort(items.slice(0, middle)), mergeSort(items.slice(middle)));
}

/**
 * A stable sort by Python's `<` (LANGUAGE.md section 5). A nan anywhere makes Python's answer depend on the sorting
 * algorithm, so PyBot refuses it; values that cannot be ordered against each other are a TypeError.
 */
export function sortValues(items: readonly Value[], span: Span): Outcome<readonly Value[]> {
  if (items.some((item) => holdsNan(item, 0))) {
    return fail(
      errorAt(
        'NotYetSupported',
        'PyBot cannot sort a list that holds a nan or nests lists too deeply',
        span
      )
    );
  }
  const sorted = mergeSort(items);
  const checked = firstUnorderable(sorted, span);
  return checked.ok ? ok(sorted) : checked;
}
