/**
 * Pirate rules (pure). Pirates are a seeded property of a hyperlane
 * (`RouteEdge.hasPirates`); the first hop through such a lane is always ambushed.
 * Sol-origin hops are pirate-immune.
 */
import { getElementBySymbol } from '@/lib/game';
import type { GameState } from './gameStateMachine.types';
import type { RouteEdge } from './mapTypes';

/** Fraction of the single most valuable cargo stack that pirates take. */
export const PIRATE_TOLL_FRACTION = 0.5;

/** Seeded chance a lane is pirated; lanes touching an Unsafe system are riskier. */
export const PIRATE_EDGE_RATE = { safe: 0.12, unsafe: 0.3 } as const;

export function findLaneEdge(
  edges: readonly RouteEdge[],
  a: string,
  b: string
): RouteEdge | undefined {
  return edges.find(
    (e) => (e.sourceId === a && e.targetId === b) || (e.sourceId === b && e.targetId === a)
  );
}

/** True when the active hop runs along a pirated lane that has not ambushed yet. */
export function isAmbushPending(state: GameState): boolean {
  const hop = state.activeHop;
  if (!hop || state.ambushTriggeredThisLeg || hop.fromNodeId === 'sol') return false;
  return findLaneEdge(state.universeEdges, hop.fromNodeId, hop.toNodeId)?.hasPirates === true;
}

/**
 * The toll pirates take: half (floored, at least 1) of the most valuable stack
 * (baseline value × quantity; ties broken by symbol). Empty hold → `{}`.
 */
export function computePirateToll(
  cargo: Readonly<Record<string, number>>
): Readonly<Record<string, number>> {
  const value = (symbol: string, qty: number): number =>
    (getElementBySymbol(symbol)?.baselineValue ?? 0) * qty;
  const entries = Object.entries(cargo).filter(([, qty]) => qty > 0);
  const stacks = entries.reduce<typeof entries>((acc, entry) => {
    const insertIndex = acc.findIndex(
      ([a, qa]) =>
        value(entry[0], entry[1]) > value(a, qa) ||
        (value(entry[0], entry[1]) === value(a, qa) && entry[0] < a)
    );
    if (insertIndex === -1) return [...acc, entry];
    return [...acc.slice(0, insertIndex), entry, ...acc.slice(insertIndex)];
  }, []);
  if (stacks.length === 0) return {};
  const [symbol, qty] = stacks[0];
  return { [symbol]: Math.max(1, Math.floor(qty * PIRATE_TOLL_FRACTION)) };
}
