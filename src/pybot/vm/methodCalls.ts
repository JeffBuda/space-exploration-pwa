import type { AttributeNode, CallNode, Span } from '../ast/nodes';
import { evalAll } from './evaluation';
import { findMethod, type BoundMethod } from './methods';
import { chargeWork, settle } from './natives';
import { commitPlace, evalPlace, readPlace, writePlace, type Place } from './places';
import { done, failure, type Step, type VmState } from './state';
import type { Value } from './values';

interface MethodCall {
  readonly place: Place;
  readonly receiver: Value;
  readonly bound: BoundMethod;
  readonly args: readonly Value[];
  readonly name: string;
}

/**
 * `receiver.name(args)`. The receiver is evaluated as a place, so a method that changes it in Python (`append`, `sort`)
 * can rebuild the collection and write it back to the name it came from (PB-125). Methods that do not change the
 * receiver never touch the place.
 */
export function evalMethodCall(state: VmState, node: CallNode, method: AttributeNode): Step<Value> {
  const place = evalPlace(state, method.value);
  if (!place.ok) {
    return place;
  }
  const receiver = readPlace(place.value, node.span);
  if (!receiver.ok) {
    return failure(receiver.error);
  }
  const bound = findMethod(receiver.value, method.attr, node.span);
  if (!bound.ok) {
    return failure(bound.error);
  }
  const args = evalAll(place.state, node.args);
  return args.ok
    ? runMethod(
        args.state,
        {
          place: place.value,
          receiver: receiver.value,
          bound: bound.value,
          args: args.value,
          name: method.attr,
        },
        node.span
      )
    : args;
}

function runMethod(state: VmState, call: MethodCall, span: Span): Step<Value> {
  const result = call.bound(call.args, span);
  if (!result.ok) {
    return failure(result.error);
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

/** Writes the receiver's new value back along its place and answers with the method's own value. */
function storeUpdate(state: VmState, place: Place, update: Update, span: Span): Step<Value> {
  const written = writePlace(place, update.updated, span);
  if (!written.ok) {
    return failure(written.error);
  }
  const stored = commitPlace(state, place, written.value, span);
  return stored.ok ? done(stored.state, update.value) : stored;
}
