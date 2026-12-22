import type { AugAssignNode, BinaryOperator, Span } from '../ast/nodes';
import { errorAt } from './errors';
import { iterate } from './iteration';
import { settleSequence } from './natives';
import { binaryOperation } from './operators';
import { ok, type Outcome } from './outcome';
import { commitPlace, evalPlace, readPlace, writePlace, type Place } from './places';
import { bindName, lookupName } from './scope';
import {
  continueWith,
  done,
  failure,
  faulted,
  stepToFlow,
  type Flow,
  type Step,
  type VmState,
} from './state';
import { listValue, type Value } from './values';

/** `current op= value`. A list's `+=` extends it with any iterable, as in Python; every other operator is the plain one. */
function augmentedOperation(
  op: BinaryOperator,
  current: Value,
  value: Value,
  span: Span
): Outcome<Value> {
  if (current.type === 'list' && op === 'Add') {
    const items = iterate(value, span);
    return items.ok ? ok(listValue([...current.items, ...items.value])) : items;
  }
  return binaryOperation(op, current, value, span);
}

function settled(state: VmState, result: Outcome<Value>, span: Span): Step<Value> {
  if (!result.ok) {
    return failure(state, result.error);
  }
  const charged = settleSequence(state, result.value, span);
  return charged.ok ? done(charged.state, result.value) : charged;
}

function augmentName(state: VmState, node: AugAssignNode, name: string): Flow {
  const current = lookupName(state, name, node.target.span);
  if (!current.ok) {
    return stepToFlow(current);
  }
  return continueWith(state.evaluate(current.state, node.value), (next, value) =>
    continueWith(
      settled(next, augmentedOperation(node.op, current.value, value, node.span), node.span),
      (after, result): Flow => ({ tag: 'next', state: bindName(after, name, result) })
    )
  );
}

interface ItemUpdate {
  readonly place: Place;
  readonly current: Value;
  readonly value: Value;
}

function storeAugmented(state: VmState, update: ItemUpdate, node: AugAssignNode): Step<null> {
  const result = settled(
    state,
    augmentedOperation(node.op, update.current, update.value, node.span),
    node.span
  );
  if (!result.ok) {
    return result;
  }
  const written = writePlace(update.place, result.value, node.span);
  return written.ok
    ? commitPlace(result.state, update.place, written.value, node.span)
    : failure(result.state, written.error);
}

function augmentItem(state: VmState, node: AugAssignNode): Flow {
  const place = evalPlace(state, node.target);
  if (!place.ok) {
    return stepToFlow(place);
  }
  const current = readPlace(place.value, node.span);
  if (!current.ok) {
    return faulted(state, current.error);
  }
  return continueWith(state.evaluate(place.state, node.value), (next, value) =>
    continueWith(
      storeAugmented(next, { place: place.value, current: current.value, value }, node),
      (after): Flow => ({ tag: 'next', state: after })
    )
  );
}

/** An augmented assignment to a name or to an item (`x += 1`, `d[k] += 1`). Python's other targets are not run yet. */
export function execAugAssign(state: VmState, node: AugAssignNode): Flow {
  if (node.target.kind === 'Name') {
    return augmentName(state, node, node.target.id);
  }
  if (node.target.kind === 'Subscript') {
    return augmentItem(state, node);
  }
  return faulted(
    state,
    errorAt('NotYetSupported', 'PyBot can only update a name or an item yet', node.span)
  );
}
