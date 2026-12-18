import type { PyNode } from './nodes';

/**
 * The direct children of a node, in field order: every node-valued field, or every node in a list-valued
 * field. A Dict lists its keys before its values. The facade uses this to find the first error.
 */
export function childrenOf(node: PyNode): readonly PyNode[] {
  return Object.values(node).flatMap(childNodesOf);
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
