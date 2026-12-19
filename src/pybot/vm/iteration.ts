import type { Span } from '../ast/nodes';
import { viewItems } from './dicts';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { textChars } from './text';
import { strValue, typeName, type Value } from './values';

/**
 * The items a `for` loop, `list(...)`, `in` or `extend` sees. A dict yields its keys. Items are read up front, which
 * is safe because collections are copied on update and cannot change under a loop.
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
  return value.type === 'view'
    ? ok(viewItems(value.kind, value.entries))
    : fail(errorAt('TypeError', `'${typeName(value)}' object is not iterable`, span));
}
