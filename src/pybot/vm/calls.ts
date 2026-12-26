import type { Span } from '../ast/nodes';
import { isQueryName } from '../queries/spec';
import { isVerbName } from '../verbs/table';
import { bindArguments, type CallArgs } from './arguments';
import { buildsCollection, callBuiltin, isPrintBuiltin, readsItems } from './builtins';
import { printCall } from './console';
import { errorAt, type PyError } from './errors';
import { callFluentNotes, isFluentNotesFn } from './fluentNotes';
import { callExtreme, callSorted } from './keyedOps';
import { spend } from './meter';
import { chargeWork, settle } from './natives';
import { callQuery } from './queries';
import { isRandomFunction } from './random/randomTable';
import { callRandom } from './randomCalls';
import { enterFunction, enterLambda } from './scope';
import { done, failure, pausedStep, type Step, type VmState } from './state';
import { NONE, typeName, type FunctionValue, type LambdaValue, type Value } from './values';
import { callVerb } from './verbs';
import { IS_LEGAL_ACTION } from '../check/names';
import { callIsLegalAction } from './legalAction';
import { callVirtualLib, isVirtualLibFn } from './virtualLibs';

/** Calls a function, lambda, or builtin with evaluated positional and keyword arguments. */
export function callValue(
  state: VmState,
  callee: Value,
  callArgs: CallArgs,
  span: Span
): Step<Value> {
  if (callee.type === 'function') {
    return callFunction(state, callee, callArgs, span);
  }
  if (callee.type === 'lambda') {
    return callLambda(state, callee, callArgs, span);
  }
  if (callee.type === 'builtin') {
    return callNative(state, callee.name, callArgs, span);
  }
  return failure(state, errorAt('TypeError', `'${typeName(callee)}' object is not callable`, span));
}

/** Builtins supporting keyword arguments (`sorted`, `min`, `max`). */
function callKeyedBuiltin(
  state: VmState,
  name: string,
  callArgs: CallArgs,
  span: Span
): Step<Value> | undefined {
  if (name === 'sorted') {
    return callSorted(state, callArgs, span, callValue);
  }
  if (name === 'min') {
    return callExtreme(state, callArgs, { name: 'min', preferred: 'Lt', span, invoke: callValue });
  }
  if (name === 'max') {
    return callExtreme(state, callArgs, { name: 'max', preferred: 'Gt', span, invoke: callValue });
  }
  return undefined;
}

/** The natives that are not ordinary builtins: virtual libs, player verbs, native queries, print and random. */
function callSpecialNative(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> | undefined {
  if (isVirtualLibFn(name)) return callVirtualLib(state, name, args, span);
  if (isVerbName(name)) return callVerb(state, name, args, span);
  if (isQueryName(name)) return callQuery(state, name, args, span);
  if (name === IS_LEGAL_ACTION) return callIsLegalAction(state, args, span);
  if (isPrintBuiltin(name)) return printCall(state, args, span);
  return isRandomFunction(name) ? callRandom(state, name, args, span) : undefined;
}

/** Calls a builtin and charges what it read and built. print writes to the console instead of returning a value. */
function callNative(state: VmState, name: string, callArgs: CallArgs, span: Span): Step<Value> {
  if (isFluentNotesFn(name)) {
    return callFluentNotes(state, name, callArgs, span);
  }
  const keyed = callKeyedBuiltin(state, name, callArgs, span);
  if (keyed !== undefined) {
    return keyed;
  }
  if (callArgs.keywords.size > 0) {
    return failure(state, errorAt('TypeError', `${name}() takes no keyword arguments`, span));
  }
  return (
    callSpecialNative(state, name, callArgs.positional, span) ??
    callPlainBuiltin(state, name, callArgs.positional, span)
  );
}

function callPlainBuiltin(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const outcome = callBuiltin(name, args, span);
  if (!outcome.ok) {
    return failure(state, outcome.error);
  }
  const charged = readsItems(name) ? chargeWork(state, args, false, span) : done(state, null);
  const settled = charged.ok
    ? settle(charged.state, [outcome.value], buildsCollection(name), span)
    : charged;
  return settled.ok ? done(settled.state, outcome.value) : settled;
}

/**
 * Calls a def with positional, keyword, and default arguments. The body runs in a new frame; the caller gets its
 * own frame back, with the instructions, allocations, telemetry, logs, debug events and console lines the body spent.
 */
export function callFunction(
  state: VmState,
  fn: FunctionValue,
  callArgs: CallArgs,
  span: Span
): Step<Value> {
  const bound = bindArguments(
    { name: fn.definition.name, params: fn.definition.params, defaults: fn.defaults },
    callArgs,
    span
  );
  if (!bound.ok) {
    return failure(state, bound.error);
  }
  const caller = withCallSite(state, span);
  if (caller.frames.length + 1 > caller.limits.callDepth) {
    return failure(caller, errorAt('RecursionError', 'maximum recursion depth exceeded', span));
  }
  const charged = spend(caller, span, 1, `enter ${fn.definition.name}`);
  if (!charged.ok) {
    return charged;
  }
  const flow = state.runBlock(
    enterFunction(charged.state, fn, bound.value, span),
    fn.definition.body
  );
  if (flow.tag === 'paused') {
    return pausedStep(returnedFrom(caller, flow.state), flow.pause);
  }
  if (flow.tag === 'fault') {
    return failure(returnedFrom(caller, flow.state), reportedFault(flow.state, flow.error, span));
  }
  const returned = returnedFrom(caller, flow.state);
  return done(returned, flow.tag === 'return' ? flow.value : NONE);
}

/** Calls a `lambda` value with positional, keyword, and default arguments. */
function callLambda(state: VmState, fn: LambdaValue, callArgs: CallArgs, span: Span): Step<Value> {
  const bound = bindArguments(
    { name: '<lambda>', params: fn.node.params, defaults: fn.defaults },
    callArgs,
    span
  );
  if (!bound.ok) {
    return failure(state, bound.error);
  }
  const caller = withCallSite(state, span);
  if (caller.frames.length + 1 > caller.limits.callDepth) {
    return failure(caller, errorAt('RecursionError', 'maximum recursion depth exceeded', span));
  }
  const charged = spend(caller, span, 1, 'enter <lambda>');
  if (!charged.ok) {
    return charged;
  }
  const entered = enterLambda(charged.state, fn, bound.value);
  const result = entered.evaluate(entered, fn.node.body);
  if (!result.ok) {
    return 'paused' in result
      ? pausedStep(returnedFrom(caller, result.state), result.paused)
      : failure(returnedFrom(caller, result.state), result.error);
  }
  return done(returnedFrom(caller, result.state), result.value);
}

/**
 * A fault raised in a helper-library frame is reported at the script's call of the helper, since the helper's own
 * lines are not in the script (S3-4). A fault raised deeper, in a script def the helper called, keeps its own line.
 */
function reportedFault(faulted: VmState, error: PyError, span: Span): PyError {
  if (faulted.frames.at(-1)?.home !== 'pybot') {
    return error;
  }
  const trace = error.trace.map((line, index, all) =>
    index === all.length - 1 ? { ...line, span } : line
  );
  return { ...error, span, trace };
}

/**
 * The caller is at the call it is making, so a fault or pause inside the callee reports that line and captures its
 * locals snapshot for the Call Stack / Locals debugger panes.
 */
function withCallSite(state: VmState, span: Span): VmState {
  const outer = state.frames.slice(0, -1);
  const current = state.frames.at(-1);
  if (current === undefined || current.home === 'pybot') {
    return state;
  }
  return { ...state, frames: [...outer, { ...current, at: span, locals: state.scope.values }] };
}

/**
 * The caller's frame, with the counters, telemetry, logs, debug events, console, generator, memory and module of
 * the callee: a call's cost stays on the run and its local names do not leak.
 */
function returnedFrom(caller: VmState, callee: VmState): VmState {
  return {
    ...caller,
    hosted: callee.hosted,
    instructions: callee.instructions,
    allocations: callee.allocations,
    copied: callee.copied,
    peakStack: Math.max(caller.peakStack, callee.peakStack),
    memory: callee.memory,
    console: callee.console,
    probeLogs: callee.probeLogs,
    debugEvents: callee.debugEvents,
    trace: callee.trace,
    stepsExecuted: callee.stepsExecuted,
    breakpointsHit: callee.breakpointsHit,
    random: callee.random,
    module: callee.module,
    importedState: callee.importedState,
  };
}
