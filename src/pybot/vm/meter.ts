import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { errorAt } from './errors';
import { done, failure, type Step, type VmState } from './state';

/**
 * Instruction and allocation metering (LANGUAGE.md section 8). The counters live in the state, so a fault discards
 * them with everything else and the meter itself has no mutation.
 */
export function spend(state: VmState, span: Span, cost = 1): Step<null> {
  const instructions = state.instructions + cost;
  if (instructions > PYBOT_LIMITS.instructions) {
    return failure(
      errorAt(
        'BudgetExceeded',
        `the script ran more than ${PYBOT_LIMITS.instructions} instructions in one run`,
        span
      )
    );
  }
  return done({ ...state, instructions }, null);
}

/** Charges the creation of lists, tuples or dicts against the per-run allocation limit. */
export function allocate(state: VmState, span: Span): Step<null> {
  const allocations = state.allocations + 1;
  if (allocations > PYBOT_LIMITS.allocations) {
    return failure(
      errorAt(
        'AllocationLimit',
        `the script created more than ${PYBOT_LIMITS.allocations} lists, tuples and dicts in one run`,
        span
      )
    );
  }
  return done({ ...state, allocations }, null);
}

/** Charges the elements copied by one collection update against the per-run copy budget (PB-127). */
export function copyElements(state: VmState, count: number, span: Span): Step<null> {
  const copied = state.copied + count;
  if (copied > PYBOT_LIMITS.copiedElements) {
    return failure(
      errorAt(
        'AllocationLimit',
        `the script copied more than ${PYBOT_LIMITS.copiedElements} list or dict elements in one run`,
        span
      )
    );
  }
  return done({ ...state, copied }, null);
}
