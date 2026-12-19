import type { ForNode, Statement, WhileNode } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { evalExpr } from './expressions';
import { iterate } from './iteration';
import { rangeItemAt, rangeLength } from './rangeMath';
import { continueWith, faulted, type Flow, type Step, type VmState } from './state';
import { assignTarget } from './targets';
import { intValue, truthy, type Value } from './values';

/** Loop state between iterations. `exhausted` runs the else block; `broke` skips it; `stop` is a return or fault. */
type Loop =
  | { readonly tag: 'running' | 'exhausted'; readonly state: VmState }
  | { readonly tag: 'broke'; readonly state: VmState }
  | { readonly tag: 'stop'; readonly flow: Flow };

/**
 * A loop has no list to fold over in a while, nor in a for over a range, so it folds over one slot per possible
 * iteration. Each iteration costs at least one instruction, so the budget faults before the slots run out.
 */
const LOOP_SLOTS: readonly null[] = Object.freeze(
  Array.from({ length: PYBOT_LIMITS.instructions + 1 }, () => null)
);

export function execWhile(state: VmState, node: WhileNode): Flow {
  const finished = LOOP_SLOTS.reduce<Loop>(
    (loop) => (loop.tag === 'running' ? whileIteration(loop.state, node) : loop),
    { tag: 'running', state }
  );
  return concludeLoop(finished, node.orelse);
}

function whileIteration(state: VmState, node: WhileNode): Loop {
  return continueLoop(evalExpr(state, node.test), (next, test) =>
    truthy(test) ? bodyIteration(next, node.body) : { tag: 'exhausted', state: next }
  );
}

export function execFor(state: VmState, node: ForNode): Flow {
  return continueWith(evalExpr(state, node.iter), (next, iterable) => {
    if (iterable.type === 'range') {
      return concludeLoop(rangeLoop(next, node, iterable), node.orelse);
    }
    const items = iterate(iterable, node.span);
    if (!items.ok) {
      return faulted(next, items.error);
    }
    const loop = items.value.reduce<Loop>(
      (acc, item) => (acc.tag === 'running' ? forIteration(acc.state, node, item) : acc),
      { tag: 'running', state: next }
    );
    return concludeLoop(loop, node.orelse);
  });
}

/**
 * A for loop over a range reads each item when its turn comes, so `range(10**9)` costs only the iterations that run.
 * The fold has at most one slot per possible iteration, and each iteration costs at least one instruction, so the
 * budget faults before the slots run out.
 */
function rangeLoop(
  state: VmState,
  node: ForNode,
  range: Extract<Value, { readonly type: 'range' }>
): Loop {
  const count = Math.min(rangeLength(range), LOOP_SLOTS.length);
  return Array.from({ length: count }, (_, index) => index).reduce<Loop>(
    (loop, index) =>
      loop.tag === 'running'
        ? forIteration(loop.state, node, intValue(rangeItemAt(range, index)))
        : loop,
    { tag: 'running', state }
  );
}

function forIteration(state: VmState, node: ForNode, item: Value): Loop {
  const bound = assignTarget(state, node.target, item);
  return bound.ok
    ? bodyIteration(bound.state, node.body)
    : { tag: 'stop', flow: faulted(bound.state, bound.error) };
}

function bodyIteration(state: VmState, body: readonly Statement[]): Loop {
  const flow = state.runBlock(state, body);
  switch (flow.tag) {
    case 'next':
    case 'continue':
      return { tag: 'running', state: flow.state };
    case 'break':
      return { tag: 'broke', state: flow.state };
    case 'return':
    case 'fault':
      return { tag: 'stop', flow };
  }
}

function continueLoop<T>(step: Step<T>, next: (state: VmState, value: T) => Loop): Loop {
  return step.ok
    ? next(step.state, step.value)
    : { tag: 'stop', flow: faulted(step.state, step.error) };
}

/** A loop ends by running its else block when it was not broken out of, as Python's `for ... else` does. */
function concludeLoop(loop: Loop, orelse: readonly Statement[]): Flow {
  switch (loop.tag) {
    case 'broke':
      return { tag: 'next', state: loop.state };
    case 'stop':
      return loop.flow;
    case 'running':
    case 'exhausted':
      return loop.state.runBlock(loop.state, orelse);
  }
}
