import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { errorAt, type PyError } from './errors';
import type { Value } from './values';

/** Items in a list, tuple, dict or view; 0 for anything else. This is what a copy of the collection costs. */
export function itemCount(value: Value): number {
  if (value.type === 'list' || value.type === 'tuple') {
    return value.items.length;
  }
  return value.type === 'dict' || value.type === 'view' ? value.entries.size : 0;
}

/** The fault for a string, list, tuple or dict past its size cap (LANGUAGE.md section 3), or undefined if it fits. */
export function oversize(value: Value, span: Span): PyError | undefined {
  if (value.type === 'str' && value.value.length > PYBOT_LIMITS.maxStringChars) {
    return errorAt(
      'MemoryLimit',
      `a string may hold at most ${PYBOT_LIMITS.maxStringChars} characters`,
      span
    );
  }
  return itemCount(value) > PYBOT_LIMITS.maxItems
    ? errorAt('MemoryLimit', `a collection may hold at most ${PYBOT_LIMITS.maxItems} items`, span)
    : undefined;
}

/** The size a repeat would reach, checked before anything is built so `"x" * 10**9` never allocates. */
export function repeatedTooBig(length: number, count: number, isText: boolean): boolean {
  const cap = isText ? PYBOT_LIMITS.maxStringChars : PYBOT_LIMITS.maxItems;
  return count > 0 && length * count > cap;
}
