import type { Span } from '../ast/nodes';
import { allocate, copyElements, spend } from './meter';
import { done, failure, type Step, type VmState } from './state';
import { itemCount, oversize } from './sizes';
import { textLength } from './text';
import type { Value } from './values';

function sizeOf(value: Value): number {
  return value.type === 'str' ? textLength(value.value) : itemCount(value);
}

/**
 * Charges what a builtin or method costs beyond its call node: one instruction for every 8 items it reads, or one
 * per item for a sort, which Python does in n log n but PyBot prices flat to stay predictable (LANGUAGE.md section 8).
 */
export function chargeWork(
  state: VmState,
  inputs: readonly Value[],
  perItem: boolean,
  span: Span
): Step<null> {
  const items = Math.max(0, ...inputs.map(sizeOf));
  const cost = perItem ? items : Math.ceil(items / 8);
  return cost === 0 ? done(state, null) : spend(state, span, cost);
}

/** Checks a call's results against the size caps and counts a freshly built collection as an allocation. */
export function settle(
  state: VmState,
  results: readonly Value[],
  allocates: boolean,
  span: Span
): Step<null> {
  const tooBig = results
    .map((result) => oversize(result, span))
    .find((fault) => fault !== undefined);
  if (tooBig !== undefined) {
    return failure(tooBig);
  }
  return allocates ? allocate(state, span) : done(state, null);
}

/**
 * After `+` or `*` on sequences: a new list or tuple is an allocation and a copy of its items, and any result must fit
 * the size caps. Anything else (a number, a dict) passes through free.
 */
export function settleSequence(state: VmState, result: Value, span: Span): Step<null> {
  const tooBig = oversize(result, span);
  if (tooBig !== undefined) {
    return failure(tooBig);
  }
  if (result.type !== 'list' && result.type !== 'tuple') {
    return done(state, null);
  }
  const copied = copyElements(state, itemCount(result), span);
  return copied.ok ? allocate(copied.state, span) : copied;
}
