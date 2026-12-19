import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { viewItems } from './dicts';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { rangeItemAt, rangeLength } from './rangeMath';
import { textChars } from './text';
import { intValue, strValue, typeName, type Value } from './values';

/** The items a range holds, read up front. A range longer than a collection may be is refused rather than built. */
function rangeItems(
  value: Extract<Value, { readonly type: 'range' }>,
  span: Span
): Outcome<readonly Value[]> {
  const length = rangeLength(value);
  if (length > PYBOT_LIMITS.maxItems) {
    const message = `a range of ${length} items is too long to read at once; loop over it with for instead`;
    return fail(errorAt('MemoryLimit', message, span));
  }
  return ok(Array.from({ length }, (_, index) => intValue(rangeItemAt(value, index))));
}

/**
 * The items a `for` loop, `list(...)`, `in` or `extend` sees. A dict yields its keys. Items are read up front, which
 * is safe because collections are copied on update and cannot change under a loop. A `for` over a range does not come
 * here: it counts through the range one item at a time (loops.ts).
 */
export function iterate(value: Value, span: Span): Outcome<readonly Value[]> {
  if (value.type === 'list' || value.type === 'tuple') {
    return ok(value.items);
  }
  if (value.type === 'str') {
    return ok(textChars(value.value).map(strValue));
  }
  if (value.type === 'dict') {
    return ok(viewItems('keys', value.entries));
  }
  if (value.type === 'view') {
    return ok(viewItems(value.kind, value.entries));
  }
  if (value.type === 'iterator') {
    return ok(value.items);
  }
  return value.type === 'range'
    ? rangeItems(value, span)
    : fail(errorAt('TypeError', `'${typeName(value)}' object is not iterable`, span));
}
