/**
 * Test-only invariant check for fog-of-war discovery state (not shipped in the app).
 */
import type { StarNode } from '@/engine/mapTypes';

/** Subset of `GameState` the discovery invariants inspect. */
interface DiscoveryInvariantState {
  readonly currentLocationId: string;
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly universeNodes: Readonly<Record<string, StarNode>>;
}

function assertSystemIsKnownNotFrontier(
  nodes: Readonly<Record<string, StarNode>>,
  systemId: string,
  label: string
): void {
  const node = Object.prototype.hasOwnProperty.call(nodes, systemId) ? nodes[systemId] : undefined;
  if (!node) throw new Error(`${label} "${systemId}" is missing from universeNodes`);
  if (node.isFrontier) throw new Error(`${label} "${systemId}" must not be isFrontier`);
  if (!node.isDiscovered) throw new Error(`${label} "${systemId}" must be isDiscovered`);
}

/**
 * Pure invariant check: the current system is revealed, discovered and never a
 * frontier; every scanned system is likewise discovered and non-frontier.
 * Throws a descriptive Error on the first violation; returns void otherwise.
 */
export function assertValidDiscoveryInvariants(state: DiscoveryInvariantState): void {
  if (!state.revealedNodeIds.includes(state.currentLocationId)) {
    throw new Error(`currentLocationId "${state.currentLocationId}" is not in revealedNodeIds`);
  }
  assertSystemIsKnownNotFrontier(state.universeNodes, state.currentLocationId, 'Current system');
  state.scannedSystemIds.forEach((id) =>
    assertSystemIsKnownNotFrontier(state.universeNodes, id, 'Scanned system')
  );
}
