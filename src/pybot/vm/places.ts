import type { Expression, Span, SubscriptNode } from '../ast/nodes';
import { errorAt } from './errors';
import { getItem, setItem } from './indexing';
import { spend, copyElements } from './meter';
import { ok, type Outcome } from './outcome';
import { bindName } from './scope';
import { storeMemory } from './memory';
import { MEMORY_NAME } from './names';
import { done, failure, type Step, type VmState } from './state';
import { itemCount, oversize } from './sizes';
import type { Value } from './values';

/**
 * A place a collection can be changed through: a name, or a name indexed one or more times (`a`, `a[i]`, `a[i][j]`).
 * PyBot never mutates a collection (PB-125), so an update builds the new value and writes it back along this path.
 */
export interface Place {
  readonly root: Expression;
  readonly rootValue: Value;
  readonly indices: readonly Value[];
}

/** A rewritten root and how many elements the rewrite copied. */
interface Written {
  readonly value: Value;
  readonly copied: number;
}

function subscriptChain(node: Expression): {
  readonly root: Expression;
  readonly links: readonly SubscriptNode[];
} {
  if (node.kind !== 'Subscript') {
    return { root: node, links: [] };
  }
  const inner = subscriptChain(node.value);
  return { root: inner.root, links: [...inner.links, node] };
}

/** Evaluates the root and each index once, left to right, as CPython does before it reads or writes. */
export function evalPlace(state: VmState, node: Expression): Step<Place> {
  const { root, links } = subscriptChain(node);
  const start = state.evaluate(state, root);
  if (!start.ok) {
    return start;
  }
  return links.reduce<Step<Place>>(
    (acc, link) => {
      if (!acc.ok) {
        return acc;
      }
      const charged = spend(acc.state, link.span, 1, 'index');
      const index = charged.ok ? state.evaluate(charged.state, link.slice) : charged;
      return index.ok
        ? done(index.state, { ...acc.value, indices: [...acc.value.indices, index.value] })
        : index;
    },
    done(start.state, { root, rootValue: start.value, indices: [] })
  );
}

/** The value now stored at the place. */
export function readPlace(place: Place, span: Span): Outcome<Value> {
  return place.indices.reduce<Outcome<Value>>(
    (acc, index) => (acc.ok ? getItem(acc.value, index, span) : acc),
    ok(place.rootValue)
  );
}

function writeChild(
  container: Value,
  indices: readonly Value[],
  replacement: Value,
  span: Span
): Outcome<Written> {
  const child = getItem(container, indices[0], span);
  return child.ok ? writeBelow(child.value, indices.slice(1), replacement, span) : child;
}

function writeBelow(
  container: Value,
  indices: readonly Value[],
  replacement: Value,
  span: Span
): Outcome<Written> {
  const [index, ...rest] = indices;
  const inner =
    rest.length === 0
      ? ok({ value: replacement, copied: 0 })
      : writeChild(container, indices, replacement, span);
  if (!inner.ok) {
    return inner;
  }
  const stored = setItem(container, index, inner.value.value, span);
  return stored.ok
    ? ok({ value: stored.value, copied: inner.value.copied + itemCount(stored.value) })
    : stored;
}

/** The root as it is after `replacement` is stored at the place; with no indices that is the replacement itself. */
export function writePlace(place: Place, replacement: Value, span: Span): Outcome<Written> {
  return place.indices.length === 0
    ? ok({ value: replacement, copied: 0 })
    : writeBelow(place.rootValue, place.indices, replacement, span);
}

function globalInDef(state: VmState, name: string): boolean {
  return state.scope.locals !== null && !state.scope.locals.has(name);
}

function isMemoryRoot(state: VmState, name: string): boolean {
  return (
    state.importedState.get(name) === MEMORY_NAME ||
    (state.scope.home === 'pybot' && name === MEMORY_NAME)
  );
}

/**
 * Stores the rewritten root back into its name and charges the copy. A root that is not a name (a call result such as
 * `d.get(k)`, which in Python is the very list stored in `d`) could be shared, and PyBot cannot see sharing, so it faults.
 */
export function commitPlace(
  state: VmState,
  place: Place,
  written: Written,
  span: Span
): Step<null> {
  const tooBig = oversize(written.value, span);
  if (tooBig !== undefined) {
    return failure(state, tooBig);
  }
  if (place.root.kind !== 'Name') {
    return failure(
      state,
      errorAt('NotYetSupported', 'PyBot changes a list or dict only through a name', span)
    );
  }
  const charged = copyElements(state, written.copied, span);
  if (!charged.ok) {
    return charged;
  }
  if (isMemoryRoot(charged.state, place.root.id)) {
    return storeMemory(charged.state, written.value, span);
  }
  if (globalInDef(charged.state, place.root.id)) {
    const message = `PyBot cannot change the module-level collection '${place.root.id}' inside a def`;
    return failure(charged.state, errorAt('NotYetSupported', message, span));
  }
  return done(bindName(charged.state, place.root.id, written.value), null);
}

/** `target[...] = value`: rewrites the root along the target's place and stores it back. */
export function storePlace(state: VmState, target: Expression, value: Value): Step<null> {
  const place = evalPlace(state, target);
  if (!place.ok) {
    return place;
  }
  const written = writePlace(place.value, value, target.span);
  return written.ok
    ? commitPlace(place.state, place.value, written.value, target.span)
    : failure(place.state, written.error);
}
