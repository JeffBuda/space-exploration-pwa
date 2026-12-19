import type { Expression, Span } from '../ast/nodes';
import { errorAt } from './errors';
import { bindName } from './scope';
import { done, failure, type Step, type VmState } from './state';
import { typeName, type Value } from './values';

/** Binds a value to a target: a name, or a tuple or list that unpacks it (LANGUAGE.md section 2). */
export function assignTarget(state: VmState, target: Expression, value: Value): Step<null> {
  if (target.kind === 'Name') {
    return done(bindName(state, target.id, value), null);
  }
  if (target.kind === 'Tuple' || target.kind === 'List') {
    return unpack(state, target.elts, value, target.span);
  }
  return failure(
    errorAt('NotYetSupported', 'PyBot can only assign to names and unpacked names yet', target.span)
  );
}

function unpack(
  state: VmState,
  targets: readonly Expression[],
  value: Value,
  span: Span
): Step<null> {
  if (value.type !== 'tuple' && value.type !== 'list') {
    return failure(
      errorAt('TypeError', `cannot unpack non-iterable ${typeName(value)} object`, span)
    );
  }
  const items = value.items;
  if (items.length !== targets.length) {
    return failure(errorAt('ValueError', unpackMessage(items.length, targets.length), span));
  }
  return targets.reduce<Step<null>>(
    (acc, target, index) => (acc.ok ? assignTarget(acc.state, target, items[index]) : acc),
    done(state, null)
  );
}

function unpackMessage(given: number, expected: number): string {
  return given < expected
    ? `not enough values to unpack (expected ${expected}, got ${given})`
    : `too many values to unpack (expected ${expected})`;
}
