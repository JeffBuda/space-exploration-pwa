import type { CallNode } from '../ast/nodes';
import { evalKeywords } from './arguments';
import { callValue } from './calls';
import { errorAt } from './errors';
import { evalAll } from './evaluation';
import { evalMethodCall } from './methodCalls';
import { isInPlaceFunction } from './random/randomTable';
import { callInPlace } from './randomCalls';
import { failure, type Step, type VmState } from './state';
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
    return node.keywords.length > 0
      ? failure(
          callee.state,
          errorAt('TypeError', `${callee.value.name}() takes no keyword arguments`, node.span)
        )
      : callInPlace(callee.state, callee.value.name, node);
  }
  const args = evalAll(callee.state, node.args);
  if (!args.ok) {
    return args;
  }
  const keywords = evalKeywords(args.state, node.keywords);
  return keywords.ok
    ? callValue(
        keywords.state,
        callee.value,
        { positional: args.value, keywords: keywords.value },
        node.span
      )
    : keywords;
}
