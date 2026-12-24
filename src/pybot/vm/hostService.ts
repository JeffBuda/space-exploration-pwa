import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { done, failure, type Step, type VmState } from './state';
import { requireStrArg } from './strArg';
import type { Value } from './values';
import { arityFault } from './verbs';

/** Which entity host a service call needs (`probe`, `freighter`), and the service function asking for it. */
export interface HostNeed {
  readonly label: string;
  readonly fnName: string;
}

/** A run that has no host for the entity gets the same fault whichever entity it is. */
export function requireHost<T>(
  state: VmState,
  host: T | undefined,
  need: HostNeed,
  span: Span
): Step<T> {
  return host === undefined
    ? failure(
        state,
        errorAt('NotYetSupported', `${need.fnName}() needs a ${need.label} host`, span)
      )
    : done(state, host);
}

/** One call of a host service: its name, its arguments and where it was called. */
export interface ServiceCall {
  readonly fnName: string;
  readonly args: readonly Value[];
  readonly span: Span;
}

/** Reads a service that takes no argument: the arity is checked, then the host's own reader answers. */
export function readZeroArg(state: VmState, call: ServiceCall, read: () => Value): Step<Value> {
  const arity = arityFault(call.fnName, 0, call.args.length, call.span);
  return arity === undefined ? done(state, read()) : failure(state, arity);
}

/** Reads a service that takes one str argument, named `param` in the refusal. */
export function readOneStr(
  state: VmState,
  call: ServiceCall,
  param: string,
  read: (arg: string) => Value
): Step<Value> {
  const arity = arityFault(call.fnName, 1, call.args.length, call.span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const arg = requireStrArg(state, { fnName: call.fnName, param }, call.args[0], call.span);
  return arg.ok ? done(state, read(arg.value)) : arg;
}
