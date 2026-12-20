import type { FunctionDefNode, Span } from '../ast/nodes';
import { functionScope } from '../check/scope';
import { builtinValue } from './builtins';
import { errorAt } from './errors';
import { lookupHosted } from './hostGlobals';
import { done, failure, type Step, type VmState } from './state';
import type { Value } from './values';

/**
 * Reads a name. Inside a def, a name the def binds is local and must already be assigned; every other name is a
 * global, read from the module and then from the builtins (LANGUAGE.md section 4, CPython's symtable rule).
 */
export function lookupName(state: VmState, name: string, span: Span): Step<Value> {
  const isLocal = state.scope.locals?.has(name) === true;
  const found = (isLocal ? state.scope.values : state.module).get(name);
  if (found !== undefined) {
    return done(state, found);
  }
  if (isLocal) {
    return failure(
      state,
      errorAt(
        'UnboundLocalError',
        `cannot access local variable '${name}' where it is not associated with a value`,
        span
      )
    );
  }
  const hosted = lookupHosted(state, name, span);
  if (hosted !== undefined) {
    return hosted;
  }
  const builtin = builtinValue(name);
  return builtin === undefined
    ? failure(state, errorAt('NameError', `name '${name}' is not defined`, span))
    : done(state, builtin);
}

/** Binds a name in the current frame. Maps are copied on update, never mutated (PB-125). */
export function bindName(state: VmState, name: string, value: Value): VmState {
  const values = new Map([...state.scope.values, [name, value]]);
  const scope = { ...state.scope, values };
  return { ...state, scope, module: scope.locals === null ? values : state.module };
}

/**
 * The state a def's body starts in: a new frame whose parameters are bound to the given arguments. The caller has
 * already checked the argument count, so every parameter has an argument.
 */
export function enterFunction(
  state: VmState,
  definition: FunctionDefNode,
  args: readonly Value[]
): VmState {
  const scope = functionScope(definition);
  const bound = scope.params.map((param, index) => [param, args[index]] as const);
  return {
    ...state,
    frames: [...state.frames, { name: definition.name, at: definition.span }],
    scope: { values: new Map(bound), locals: new Set(scope.locals) },
  };
}

/** Binds a global name from any frame: memory is the one global a def may change (PB-051, PB-125). */
export function bindGlobal(state: VmState, name: string, value: Value): VmState {
  const module = new Map([...state.module, [name, value]]);
  return state.scope.locals === null
    ? { ...state, module, scope: { ...state.scope, values: module } }
    : { ...state, module };
}
