import { rankDestinations } from '@/playkit/autopilot/advisor';
import { nodeTag, type MapNodeTag } from '@/lib/mapNodeTags';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';

/** Every known system can be a Codex target, so rank them all. */
const RANK_ALL = 1000;

/** Per-star tags for the Star Map: ★ Codex targets from the advisor, else PORT or unscanned. */
export function buildMapNodeTags(
  state: GameState,
  nodes: Readonly<Record<string, StarNode>>
): Readonly<Record<string, MapNodeTag>> {
  const newSymbolsById = new Map(
    rankDestinations(state, RANK_ALL).map((score) => [score.nodeId, score.newSymbols])
  );
  return Object.fromEntries(
    Object.values(nodes).flatMap((node) => {
      const isCurrent = node.id === state.currentLocationId && state.activeHop === null;
      const tag = nodeTag(node, newSymbolsById.get(node.id) ?? [], isCurrent);
      return tag ? [[node.id, tag] as const] : [];
    })
  );
}
