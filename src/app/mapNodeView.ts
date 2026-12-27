import { nodeTag, type MapNodeTag } from '@/lib/mapNodeTags';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';

/** Per-star tags for the Star Map: PORT or unscanned. */
export function buildMapNodeTags(
  state: GameState,
  nodes: Readonly<Record<string, StarNode>>
): Readonly<Record<string, MapNodeTag>> {
  return Object.fromEntries(
    Object.values(nodes).flatMap((node) => {
      const isCurrent = node.id === state.currentLocationId && state.activeHop === null;
      const tag = nodeTag(node, isCurrent);
      return tag ? [[node.id, tag] as const] : [];
    })
  );
}
