import type { CallNode } from '../ast/nodes';
import { callValue } from './calls';
import { evalAll } from './evaluation';
import { evalMethodCall } from './methodCalls';
import { isInPlaceFunction } from './random/randomTable';
import { callInPlace } from './randomCalls';
import type { Step, VmState } from './state';
import type { Value } from './values';

/** A call. `receiver.name(...)` is a method call and finds its method on the receiver's type. */
export function evalCall(state: VmState, node: CallNode): Step<Value> {
  if (node.func.kind === 'Attribute') {
    return evalMethodCall(state, node, node.func);
  }
  const callee = state.evaluate(state, node.func);
  if (!callee.ok) {
    return callee;
  }
  if (callee.value.type === 'builtin' && isInPlaceFunction(callee.value.name)) {
    return callInPlace(callee.state, callee.value.name, node);
  }
  const args = evalAll(callee.state, node.args);
  return args.ok ? callValue(args.state, callee.value, args.value, node.span) : args;
}
