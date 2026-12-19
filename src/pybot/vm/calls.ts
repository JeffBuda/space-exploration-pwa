import type { FunctionDefNode, Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { callBuiltin } from './builtins';
import { spend } from './meter';
import { errorAt, type PyError } from './errors';
import { enterFunction } from './scope';
import { done, failure, type Step, type VmState } from './state';
import { NONE, typeName, type Value } from './values';

/** Calls a function value or a builtin with evaluated arguments; any other value is not callable. */
export function callValue(
  state: VmState,
  callee: Value,
  args: readonly Value[],
  span: Span
): Step<Value> {
  if (callee.type === 'function') {
    return callFunction(state, callee.definition, args, span);
  }
  if (callee.type === 'builtin') {
    const outcome = callBuiltin(callee.name, args, span);
    return outcome.ok ? done(state, outcome.value) : failure(outcome.error);
  }
  return failure(errorAt('TypeError', `'${typeName(callee)}' object is not callable`, span));
}

/**
 * Calls a def with positional arguments (LANGUAGE.md section 4). The body runs in a new frame; the caller gets its
 * own frame back, with the instructions and allocations the body spent.
 */
export function callFunction(
  state: VmState,
  definition: FunctionDefNode,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const arity = checkArity(definition, args.length, span);
  if (arity !== undefined) {
    return failure(arity);
  }
  if (state.depth + 1 > PYBOT_LIMITS.callDepth) {
    return failure(errorAt('RecursionError', 'maximum recursion depth exceeded', span));
  }
  const charged = spend(state, span);
  if (!charged.ok) {
    return charged;
  }
  const flow = state.runBlock(enterFunction(charged.state, definition, args), definition.body);
  if (flow.tag === 'fault') {
    return failure(flow.error);
  }
  const caller = returnedFrom(state, flow.state);
  return done(caller, flow.tag === 'return' ? flow.value : NONE);
}

/** The caller's frame, with the counters of the callee: a call's cost stays on the run, its names do not leak. */
function returnedFrom(caller: VmState, callee: VmState): VmState {
  return {
    ...caller,
    instructions: callee.instructions,
    allocations: callee.allocations,
  };
}

function checkArity(definition: FunctionDefNode, given: number, span: Span): PyError | undefined {
  const expected = definition.params.length;
  if (given === expected) {
    return undefined;
  }
  const takes = `${expected} positional ${expected === 1 ? 'argument' : 'arguments'}`;
  const were = `${given} ${given === 1 ? 'was' : 'were'} given`;
  return errorAt('TypeError', `${definition.name}() takes ${takes} but ${were}`, span);
}
