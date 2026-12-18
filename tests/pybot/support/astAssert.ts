import { expect } from 'vitest';
import { childrenOf } from '../../../src/pybot/ast/children';
import type { PyNode, UnsupportedConstruct } from '../../../src/pybot/ast/nodes';
import type { ParseOutcome } from '../../../src/pybot/grammar/parse';

/** The node types whose kind field can be K, including the one-of-two kinds of a sequence. */
type NodeOf<K extends PyNode['kind']> = PyNode extends infer N
  ? N extends PyNode
    ? K extends N['kind']
      ? N
      : never
    : never
  : never;

/** Narrows a node to one kind, failing the test with the actual kind when it differs. */
export function assertKind<K extends PyNode['kind']>(
  node: PyNode,
  kind: K
): asserts node is NodeOf<K> {
  expect(node.kind).toBe(kind);
}

/** The item at `index`; fails the test when the list is shorter. */
export function nth<T>(items: readonly T[], index: number): T {
  const item = items[index];
  expect(item, `expected an item at index ${index}`).toBeDefined();
  if (item === undefined) {
    throw new Error('unreachable: the assertion above failed');
  }
  return item;
}

/** Every node under `node`, the node itself first, in source order. */
export function nodesIn(node: PyNode): readonly PyNode[] {
  return [node, ...childrenOf(node).flatMap(nodesIn)];
}

export function constructsIn(node: PyNode): readonly UnsupportedConstruct[] {
  return nodesIn(node).flatMap((found) => (found.kind === 'Unsupported' ? [found.construct] : []));
}

/** Returns the module of a successful parse; fails the test with the error code otherwise. */
export function parsedModule(outcome: ParseOutcome) {
  expect(outcome.ok, outcome.ok ? '' : `expected a module, got ${outcome.error.code}`).toBe(true);
  if (!outcome.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.module;
}

/** Returns the error of a failed parse; fails the test when the parse succeeded. */
export function parseError(outcome: ParseOutcome) {
  expect(outcome.ok, 'expected a parse error').toBe(false);
  if (outcome.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.error;
}
