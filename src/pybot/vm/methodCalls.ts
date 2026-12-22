import type { AttributeNode, CallNode, Span } from '../ast/nodes';
import { evalKeywords, type CallArgs } from './arguments';
import { callValue } from './calls';
import { errorAt } from './errors';
import { evalAll } from './evaluation';
import { callListSort } from './keyedOps';
import { callInPlace } from './randomCalls';
import { isInPlaceFunction } from './random/randomTable';
import { isStateMember, moduleMember } from './modules';
import { findMethod, type BoundMethod } from './methods';
import { chargeWork, settle } from './natives';
import { copyElements } from './meter';
import { commitPlace, evalPlace, readPlace, writePlace, type Place } from './places';
import { resolveStateValue } from './scope';
import { done, failure, type Step, type VmState } from './state';
import { itemCount } from './sizes';
import { listValue, NONE, type Value } from './values';

interface MethodCall {
  readonly place: Place;
  readonly receiver: Value;
  readonly bound: BoundMethod;
  readonly args: readonly Value[];
  readonly name: string;
}

interface SortTarget {
  readonly place: Place;
  readonly receiver: Extract<Value, { readonly type: 'list' }>;
  readonly span: Span;
}

function evalCallArgs(state: VmState, node: CallNode): Step<CallArgs> {
  const args = evalAll(state, node.args);
  if (!args.ok) {
    return args;
  }
  const keywords = evalKeywords(args.state, node.keywords);
  return keywords.ok
    ? done(keywords.state, { positional: args.value, keywords: keywords.value })
    : keywords;
}

/**
 * `receiver.name(args)`. The receiver is evaluated as a place, so a method that changes it in Python (`append`, `sort`)
 * can rebuild the collection and write it back to the name it came from (PB-125). Methods that do not change the
 * receiver never touch the place. A module is not a receiver: `math.sqrt(x)` calls the module's function.
 */
export function evalMethodCall(state: VmState, node: CallNode, method: AttributeNode): Step<Value> {
  const place = evalPlace(state, method.value);
  if (!place.ok) {
    return place;
  }
  const receiver = readPlace(place.value, node.span);
  if (!receiver.ok) {
    return failure(place.state, receiver.error);
  }
  if (receiver.value.type === 'module') {
    return callModuleMember(place.state, receiver.value.name, method.attr, node);
  }
  return evalBoundMethod(place.state, place.value, receiver.value, { node, attr: method.attr });
}

function evalBoundMethod(
  state: VmState,
  place: Place,
  receiver: Value,
  target: { readonly node: CallNode; readonly attr: string }
): Step<Value> {
  const bound = findMethod(receiver, target.attr, target.node.span);
  if (!bound.ok) {
    return failure(state, bound.error);
  }
  const callArgs = evalCallArgs(state, target.node);
  if (!callArgs.ok) {
    return callArgs;
  }
  if (receiver.type === 'list' && target.attr === 'sort') {
    return runListSort(callArgs.state, { place, receiver, span: target.node.span }, callArgs.value);
  }
  if (callArgs.value.keywords.size > 0) {
    return failure(
      callArgs.state,
      errorAt('TypeError', `${target.attr}() takes no keyword arguments`, target.node.span)
    );
  }
  return runMethod(
    callArgs.state,
    { place, receiver, bound: bound.value, args: callArgs.value.positional, name: target.attr },
    target.node.span
  );
}

function runListSort(state: VmState, target: SortTarget, callArgs: CallArgs): Step<Value> {
  const sorted = callListSort(state, target.receiver.items, callArgs, {
    span: target.span,
    invoke: callValue,
  });
  if (!sorted.ok) {
    return sorted;
  }
  const charged = chargeWork(
    sorted.state,
    [target.receiver, ...callArgs.positional],
    true,
    target.span
  );
  if (!charged.ok) {
    return charged;
  }
  return storeUpdate(
    charged.state,
    target.place,
    { updated: listValue(sorted.value), value: NONE },
    target.span
  );
}

function callStateMember(state: VmState, attr: string, node: CallNode): Step<Value> {
  const resolved = resolveStateValue(state, attr, node.span);
  if (!resolved.ok) {
    return resolved;
  }
  const callArgs = evalCallArgs(resolved.state, node);
  return callArgs.ok
    ? callValue(callArgs.state, resolved.value, callArgs.value, node.span)
    : callArgs;
}

/** `module.name(args)`: the member is found before the arguments are evaluated, as an attribute is. */
function callModuleMember(
  state: VmState,
  module: string,
  attr: string,
  node: CallNode
): Step<Value> {
  if (isStateMember(module, attr)) {
    return callStateMember(state, attr, node);
  }
  const member = moduleMember(module, attr);
  if (member === undefined) {
    return failure(
      state,
      errorAt('AttributeError', `module '${module}' has no attribute '${attr}'`, node.span)
    );
  }
  if (member.type === 'builtin' && isInPlaceFunction(member.name)) {
    return node.keywords.length > 0
      ? failure(state, errorAt('TypeError', `${attr}() takes no keyword arguments`, node.span))
      : callInPlace(state, member.name, node);
  }
  const callArgs = evalCallArgs(state, node);
  return callArgs.ok ? callValue(callArgs.state, member, callArgs.value, node.span) : callArgs;
}

function runMethod(state: VmState, call: MethodCall, span: Span): Step<Value> {
  const result = call.bound(call.args, span);
  if (!result.ok) {
    return failure(state, result.error);
  }
  const charged = chargeWork(state, [call.receiver, ...call.args], call.name === 'sort', span);
  const settled = charged.ok
    ? settle(charged.state, [result.value.value], result.value.allocates === true, span)
    : charged;
  if (!settled.ok) {
    return settled;
  }
  const updated = result.value.updated;
  return updated === undefined
    ? done(settled.state, result.value.value)
    : storeUpdate(settled.state, call.place, { updated, value: result.value.value }, span);
}

interface Update {
  readonly updated: Value;
  readonly value: Value;
}

/**
 * Writes the receiver's new value back along its place and answers with the method's own value. The receiver is rebuilt,
 * so its elements are charged as a copy (PB-127), and the containers along its place are charged by commitPlace.
 */
function storeUpdate(state: VmState, place: Place, update: Update, span: Span): Step<Value> {
  const written = writePlace(place, update.updated, span);
  if (!written.ok) {
    return failure(state, written.error);
  }
  const copied = copyElements(state, itemCount(update.updated), span);
  if (!copied.ok) {
    return copied;
  }
  const stored = commitPlace(copied.state, place, written.value, span);
  return stored.ok ? done(stored.state, update.value) : stored;
}
