/**
 * Save migration: spaceport nodes from before docking fees existed get the
 * deterministic fee their seed and position produce.
 */
import { dockingFeeForNode } from '@/engine/financials';
import { isFiniteNumber, isRecord, type UnknownRecord } from './saveGuards';

const numberOr = (value: unknown, fallback: number): number =>
  isFiniteNumber(value) ? value : fallback;

/** Backfill deterministic docking fees on nodes from before fees existed. */
export function withDockingFees(state: UnknownRecord): UnknownRecord['universeNodes'] {
  if (!isRecord(state.universeNodes)) return state.universeNodes;
  const seed = typeof state.originalSeed === 'string' ? state.originalSeed : '';
  return Object.fromEntries(
    Object.entries(state.universeNodes).map(([id, node]) => {
      if (!isRecord(node) || typeof node.dockingFeeCredits === 'number') return [id, node];
      const fee = dockingFeeForNode(seed, {
        id: typeof node.id === 'string' ? node.id : id,
        x: numberOr(node.x, 0),
        y: numberOr(node.y, 0),
        hasSpaceport: node.hasSpaceport === true,
      });
      return [id, { ...node, dockingFeeCredits: fee }];
    })
  );
}
