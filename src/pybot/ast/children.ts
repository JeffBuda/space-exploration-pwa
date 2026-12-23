import type { PyNode } from './nodes';

/** Annotations are never evaluated, so evaluation walks skip them; the checker validates them as types. */
const UNEVALUATED_FIELDS: readonly string[] = Object.freeze(['annotation', 'returns']);

/**
 * The direct children of a node, in field order: every node-valued field, or every node in a list-valued
 * field. A Dict lists its keys before its values. The facade uses this to find the first error.
 */
export function childrenOf(node: PyNode): readonly PyNode[] {
  return Object.entries(node).flatMap(fieldChildren);
}

function fieldChildren(field: readonly [string, unknown]): readonly PyNode[] {
  const [key, value] = field;
  return UNEVALUATED_FIELDS.includes(key) ? [] : childNodesOf(value);
}

function isPyNode(value: unknown): value is PyNode {
  return typeof value === 'object' && value !== null && 'kind' in value && 'span' in value;
}

function childNodesOf(value: unknown): readonly PyNode[] {
  if (isPyNode(value)) {
    return [value];
  }
  return Array.isArray(value) ? value.filter(isPyNode) : [];
}
