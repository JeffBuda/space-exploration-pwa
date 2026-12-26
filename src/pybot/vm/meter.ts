import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { done, failure, type Step, type VmState } from './state';
import { traceCharge } from './tracing';

/**
 * Instruction and allocation metering (LANGUAGE.md section 8). The counters live in the state, so a fault discards
 * them with everything else and the meter itself has no mutation. Per-entity limits come from `state.limits`.
 * `kind` names the charge in the instruction trace: the node kind, or the label of an extra charge.
 */
export function spend(state: VmState, span: Span, cost = 1, kind = 'charge'): Step<null> {
  const instructions = state.instructions + cost;
  if (instructions > state.limits.instructions) {
    return failure(
      state,
      errorAt(
        'BudgetExceeded',
        `the script ran more than ${state.limits.instructions} instructions in one run`,
        span
      )
    );
  }
  return done(traceCharge({ ...state, instructions }, span, kind, cost), null);
}

/** Charges the creation of `count` lists, tuples or dicts against the per-run allocation limit. */
export function allocateCount(state: VmState, count: number, span: Span): Step<null> {
  const allocations = state.allocations + count;
  if (allocations > state.limits.allocations) {
    return failure(
      state,
      errorAt(
        'AllocationLimit',
        `the script created more than ${state.limits.allocations} lists, tuples and dicts in one run`,
        span
      )
    );
  }
  return done({ ...state, allocations }, null);
}

/** Charges the creation of one list, tuple or dict against the per-run allocation limit. */
export function allocate(state: VmState, span: Span): Step<null> {
  return allocateCount(state, 1, span);
}

/** Charges the elements copied by one collection update against the per-run copy budget (PB-127). */
export function copyElements(state: VmState, count: number, span: Span): Step<null> {
  const copied = state.copied + count;
  if (copied > state.limits.copiedElements) {
    return failure(
      state,
      errorAt(
        'AllocationLimit',
        `the script copied more than ${state.limits.copiedElements} list or dict elements in one run`,
        span
      )
    );
  }
  return done({ ...state, copied }, null);
}
