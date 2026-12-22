import type { Span } from '../ast/nodes';
import { functionScope } from '../check/scope';
import { isVerbName } from '../verbs/table';
import { builtinValue } from './builtins';
import { errorAt } from './errors';
import { lookupHosted } from './hostGlobals';
import { MEMORY_NAME } from './names';
import { preludeNames } from './prelude';
import { done, failure, type Step, type VmState } from './state';
import type { FunctionValue, LambdaValue, Value } from './values';

/** Resolves an explicitly imported state record (`ship`, `system`, ..., `memory`). */
export function resolveStateValue(state: VmState, stateName: string, span: Span): Step<Value> {
  if (stateName === MEMORY_NAME) {
    return done(state, state.memory);
  }
  const hosted = lookupHosted(state, stateName, span);
  return hosted ?? failure(state, errorAt('NameError', `name '${stateName}' is not defined`, span));
}

/** Looks up a name inside an internal `pybot` helper-library frame (`home === 'pybot'`). */
function lookupPreludeGlobal(state: VmState, name: string, span: Span): Step<Value> {
  if (name === 'pybot') {
    return done(state, { type: 'module', name: 'pybot' });
  }
  const library = preludeNames().get(name);
  if (library !== undefined) {
    return done(state, library);
  }
  if (name === MEMORY_NAME) {
    return done(state, state.memory);
  }
  const hosted = lookupHosted(state, name, span);
  if (hosted !== undefined) {
    return hosted;
  }
  const builtin = builtinValue(name);
  if (builtin !== undefined) {
    return done(state, builtin);
  }
  return isVerbName(name)
    ? done(state, { type: 'builtin', name })
    : failure(state, errorAt('NameError', `name '${name}' is not defined`, span));
}

/** Looks up a global name in a user script frame: only explicit imports, defs, constants, and Python builtins. */
function lookupScriptGlobal(state: VmState, name: string, span: Span): Step<Value> {
  const found = state.module.get(name);
  if (found !== undefined) {
    return done(state, found);
  }
  const stateKey = state.importedState.get(name);
  if (stateKey !== undefined) {
    return resolveStateValue(state, stateKey, span);
  }
  const builtin = builtinValue(name);
  return builtin === undefined
    ? failure(state, errorAt('NameError', `name '${name}' is not defined`, span))
    : done(state, builtin);
}

/**
 * Reads a name. Inside a def, a name the def binds is local and must already be assigned; every other name is a
 * global. User scripts have NO ambient host globals, memory, or verbs (PLAN.md §4.1).
 */
export function lookupName(state: VmState, name: string, span: Span): Step<Value> {
  if (state.scope.locals?.has(name) === true) {
    const local = state.scope.values.get(name);
    return local === undefined
      ? failure(
          state,
          errorAt(
            'UnboundLocalError',
            `cannot access local variable '${name}' where it is not associated with a value`,
            span
          )
        )
      : done(state, local);
  }
  return state.scope.home === 'pybot'
    ? lookupPreludeGlobal(state, name, span)
    : lookupScriptGlobal(state, name, span);
}

/** Binds a name in the current frame. Maps are copied on update, never mutated (PB-125). */
export function bindName(state: VmState, name: string, value: Value): VmState {
  const values = new Map([...state.scope.values, [name, value]]);
  const scope = { ...state.scope, values };
  if (scope.locals !== null) {
    return { ...state, scope };
  }
  const importedState = new Map(
    [...state.importedState].filter(([key]: readonly [string, string]) => key !== name)
  );
  return { ...state, scope, module: values, importedState };
}

/** Binds an explicitly imported host state name (`from pybot.state import ship`) at module level. */
export function bindImportedState(state: VmState, localName: string, stateName: string): VmState {
  const importedState = new Map([...state.importedState, [localName, stateName]]);
  const module = new Map(
    [...state.module].filter(([key]: readonly [string, Value]) => key !== localName)
  );
  const scope = state.scope.locals === null ? { ...state.scope, values: module } : state.scope;
  return { ...state, scope, module, importedState };
}

/**
 * The state a def's body starts in: a new frame whose parameters are bound to the given arguments.
 * Records peak call-stack depth for VM telemetry and captures initial locals for IDE debugging.
 */
export function enterFunction(
  state: VmState,
  fn: FunctionValue,
  bound: ReadonlyMap<string, Value>,
  span: Span
): VmState {
  const { definition, home } = fn;
  const scope = functionScope(definition);
  const at = home === 'pybot' ? span : definition.span;
  const tag = home === undefined ? {} : { home };
  const frames = [...state.frames, { name: definition.name, at, locals: bound, ...tag }];
  return {
    ...state,
    frames,
    peakStack: Math.max(state.peakStack, frames.length),
    scope: { values: bound, locals: new Set(scope.locals), ...tag },
  };
}

/**
 * The state a lambda's body starts in: captured enclosing locals overridden by bound lambda parameters,
 * with a `<lambda>` stack frame for debugger inspection and recursion metering.
 */
export function enterLambda(
  state: VmState,
  fn: LambdaValue,
  bound: ReadonlyMap<string, Value>
): VmState {
  const values = new Map([...fn.closure, ...bound]);
  const locals = new Set([...fn.closure.keys(), ...fn.node.params.map((param) => param.name)]);
  const frames = [...state.frames, { name: '<lambda>', at: fn.node.span, locals: values }];
  return {
    ...state,
    frames,
    peakStack: Math.max(state.peakStack, frames.length),
    scope: { values, locals },
  };
}
