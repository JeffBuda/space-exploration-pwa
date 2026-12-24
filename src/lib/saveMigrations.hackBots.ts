import { parseHackBots } from '@/engine/hackBotSave';
import { seedHackBots } from '@/engine/hackBotSeeding';
import type { HackBotRecord } from '@/engine/hackBot.types';
import type { RouteEdge } from '@/engine/mapTypes';
import { parseNoteDocs } from '@/engine/notesDocs';
import { isRecord } from '@/lib/records';
import { isFiniteNumber } from '@/lib/saveGuards';
import { isStarNodeMap } from '@/lib/saveMigrations';

function isRouteEdgeList(value: unknown): value is readonly RouteEdge[] {
  return (
    Array.isArray(value) &&
    value.every(
      (edge: unknown) =>
        isRecord(edge) &&
        typeof edge.id === 'string' &&
        typeof edge.sourceId === 'string' &&
        typeof edge.targetId === 'string' &&
        isFiniteNumber(edge.distanceLY) &&
        typeof edge.hasPirates === 'boolean'
    )
  );
}

/** The freighters a new run of this save's seed would have, or none when the universe is unreadable. */
function seedLegacyHackBots(state: Readonly<Record<string, unknown>>): readonly HackBotRecord[] {
  const { originalSeed, universeNodes, universeEdges } = state;
  if (typeof originalSeed !== 'string') return [];
  if (!isStarNodeMap(universeNodes) || !isRouteEdgeList(universeEdges)) return [];
  return seedHackBots({ originalSeed, universeNodes, universeEdges });
}

/**
 * The freighters a save keeps. Saves from before Comms have no `hackBots` field, and saves whose
 * bots are all in an older record shape (the route-clock freighters of earlier builds) have no
 * readable bot: both get the freighters their seed generates. A list that is empty, or that has any
 * well-formed bot, is kept with just its well-formed bots, so one bad record never discards the rest.
 */
function savedOrSeededHackBots(state: Readonly<Record<string, unknown>>): readonly HackBotRecord[] {
  if (!Array.isArray(state.hackBots)) return seedLegacyHackBots(state);
  const kept = parseHackBots(state.hackBots);
  return state.hackBots.length === 0 || kept.length > 0 ? kept : seedLegacyHackBots(state);
}

/** Notes default to an empty list the same way. */
export function withHackBotDefaults(state: unknown): unknown {
  if (!isRecord(state)) return state;
  return {
    ...state,
    hackBots: savedOrSeededHackBots(state),
    notesDocs: parseNoteDocs(state.notesDocs),
  };
}
