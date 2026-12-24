import type { Span } from '../ast/nodes';
import { findVerb, isDeferredVerb, type CommandArg, type VerbParam } from '../verbs/table';
import { errorAt, type PyError } from './errors';
import { collect, fail, ok, type Outcome } from './outcome';
import { done, failure, type Step, type VmState } from './state';
import { commandValue, numericOf, typeName, type Value } from './values';

/**
 * A call to a player verb (API.md section 1). The call checks its arguments and returns a command value; it runs
 * nothing. The host plans the command after the run ends (src/pybot/host). A verb takes positional arguments only,
 * so no script can pass a payload (PB-011).
 */
export function callVerb(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  if (isDeferredVerb(name)) {
    return failure(state, errorAt('NotYetSupported', `${name}() is not supported yet`, span));
  }
  const spec = findVerb(name);
  if (spec === undefined) {
    return failure(state, errorAt('NameError', `name '${name}' is not defined`, span));
  }
  return callCommand(state, { name, params: spec.params }, args, span);
}

/** A command value's name and the typed parameters it takes. */
export interface CommandShape {
  readonly name: string;
  readonly params: readonly VerbParam[];
}

/** Checks the arguments of a call against `shape` and returns its command value; nothing runs. */
export function callCommand(
  state: VmState,
  shape: CommandShape,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const { name, params } = shape;
  const arity = arityFault(name, params.length, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const checked = collect(params.map((param, index) => checkArg(name, param, args[index], span)));
  return checked.ok
    ? done(state, commandValue(name, checked.value, span))
    : failure(state, checked.error);
}

/** The TypeError for a call with the wrong number of positional arguments, in CPython's wording. */
export function arityFault(
  name: string,
  expected: number,
  given: number,
  span: Span
): PyError | undefined {
  if (given === expected) {
    return undefined;
  }
  const takes = `${expected} positional ${expected === 1 ? 'argument' : 'arguments'}`;
  const were = `${given} ${given === 1 ? 'was' : 'were'} given`;
  return errorAt('TypeError', `${name}() takes ${takes} but ${were}`, span);
}

/** A str parameter takes a str; an int parameter takes an int or a bool (as Python does), never a float. */
function checkArg(name: string, param: VerbParam, value: Value, span: Span): Outcome<CommandArg> {
  if (param.kind === 'str') {
    return value.type === 'str' ? ok(value.value) : mismatch(name, param, value, span);
  }
  const numeric = numericOf(value);
  return numeric !== undefined && !numeric.isFloat
    ? ok(numeric.value)
    : mismatch(name, param, value, span);
}

function mismatch(name: string, param: VerbParam, value: Value, span: Span): Outcome<never> {
  return fail(
    errorAt(
      'TypeError',
      `${name}() argument '${param.name}' must be ${param.kind}, not ${typeName(value)}`,
      span
    )
  );
}
