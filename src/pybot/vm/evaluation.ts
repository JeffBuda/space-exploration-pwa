import type { Expression } from '../ast/nodes';
import { done, type Step, type VmState } from './state';
import type { Value } from './values';

/** Evaluates expressions left to right, threading the state through. */
export function evalAll(state: VmState, nodes: readonly Expression[]): Step<readonly Value[]> {
  return nodes.reduce<Step<readonly Value[]>>(
    (acc, node) => {
      if (!acc.ok) {
        return acc;
      }
      const item = state.evaluate(acc.state, node);
      return item.ok ? done(item.state, [...acc.value, item.value]) : item;
    },
    done(state, [])
  );
}
