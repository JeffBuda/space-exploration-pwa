import type { Span } from '../ast/nodes';
import { allocate, allocateCount, copyElements, spend } from './meter';
import { done, failure, type Step, type VmState } from './state';
import { itemCount, oversize } from './sizes';
import { textLength } from './text';
import type { Value } from './values';
import { rangeLength } from './rangeMath';

/** The items a builtin or method reads: a range counts its length, though it is never built as a list. */
function sizeOf(value: Value): number {
  if (value.type === 'str') {
    return textLength(value.value);
  }
  if (value.type === 'range') {
    return rangeLength(value);
  }
  return value.type === 'iterator' ? value.items.length : itemCount(value);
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
  return cost === 0 ? done(state, null) : spend(state, span, cost, 'scan items');
}

/** An enumerate or zip makes one tuple per item it yields, and each tuple is an allocation (LANGUAGE.md section 8). */
function tupleAllocations(result: Value): number {
  const makesTuples =
    result.type === 'iterator' && (result.name === 'enumerate' || result.name === 'zip');
  return makesTuples ? result.items.length : 0;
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
    return failure(state, tooBig);
  }
  if (!allocates) {
    return done(state, null);
  }
  const tuples = results.reduce((sum, result) => sum + tupleAllocations(result), 0);
  return allocateCount(state, 1 + tuples, span);
}

/**
 * After `+` or `*` on sequences: a new list or tuple is an allocation and a copy of its items, and any result must fit
 * the size caps. Anything else (a number, a dict) passes through free.
 */
export function settleSequence(state: VmState, result: Value, span: Span): Step<null> {
  const tooBig = oversize(result, span);
  if (tooBig !== undefined) {
    return failure(state, tooBig);
  }
  if (result.type !== 'list' && result.type !== 'tuple') {
    return done(state, null);
  }
  const copied = copyElements(state, itemCount(result), span);
  return copied.ok ? allocate(copied.state, span) : copied;
}
