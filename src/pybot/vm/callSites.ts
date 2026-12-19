import type { CallNode } from '../ast/nodes';
import { callValue } from './calls';
import { evalAll } from './evaluation';
import { evalMethodCall } from './methodCalls';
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
  const args = evalAll(callee.state, node.args);
  return args.ok ? callValue(args.state, callee.value, args.value, node.span) : args;
}
