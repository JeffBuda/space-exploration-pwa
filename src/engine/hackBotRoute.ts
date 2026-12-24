/**
 * Where a freighter is on the star map. A freighter loops its route forever: it docks at each node
 * for a fixed dwell, then flies the lane to the next node, exactly as the player's hops are timed.
 * Its position is a pure function of the run clock, so it needs no per-tick writes and a saved run
 * resumes at the same place.
 */
import type { GameState } from './gameStateMachine.types';
import type { HackBotRecord, LocatedHackBot } from './hackBot.types';
import { armedScriptOf } from './hackBotExecutor';
import { defaultScriptOf } from './hackBotTemplates';
import type { RouteEdge } from './mapTypes';
import { getEdgeTravelMetrics } from './starMapDiscovery';

/** Game seconds a freighter stays docked at each node. A player at that node can meet it then. */
export const HACK_BOT_DWELL_SECONDS = 120;

interface RouteSegment {
  /** The node docked at, or `null` while on a lane. */
  readonly nodeId: string | null;
  readonly seconds: number;
}

function laneSeconds(edges: readonly RouteEdge[], fromId: string, toId: string): number {
  const edge = edges.find(
    (candidate) =>
      (candidate.sourceId === fromId && candidate.targetId === toId) ||
      (candidate.sourceId === toId && candidate.targetId === fromId)
  );
  return edge === undefined ? 0 : getEdgeTravelMetrics(edge.distanceLY).durationSeconds;
}

function loopSegments(route: readonly string[], edges: readonly RouteEdge[]): RouteSegment[] {
  return route.flatMap((nodeId, index) => {
    const next = route[(index + 1) % route.length] ?? nodeId;
    return [
      { nodeId, seconds: HACK_BOT_DWELL_SECONDS },
      { nodeId: null, seconds: laneSeconds(edges, nodeId, next) },
    ];
  });
}

/** Seconds for one full loop of `route`: every dwell plus every lane. */
export function routePeriodSeconds(route: readonly string[], edges: readonly RouteEdge[]): number {
  return loopSegments(route, edges).reduce((sum, segment) => sum + segment.seconds, 0);
}

function segmentAt(segments: readonly RouteSegment[], offset: number): string | null {
  if (segments.length === 0) return null;
  const [head, ...rest] = segments;
  return offset < head.seconds ? head.nodeId : segmentAt(rest, offset - head.seconds);
}

/** The node a freighter is docked at `elapsedSeconds` into the run, or `null` while it is on a lane. */
export function freighterNodeAt(
  bot: Pick<HackBotRecord, 'route' | 'phaseSeconds'>,
  edges: readonly RouteEdge[],
  elapsedSeconds: number
): string | null {
  const segments = loopSegments(bot.route, edges);
  const period = segments.reduce((sum, segment) => sum + segment.seconds, 0);
  if (period <= 0) return null;
  const offset = (((elapsedSeconds + bot.phaseSeconds) % period) + period) % period;
  return segmentAt(segments, offset);
}

export function hackBotsOf(state: GameState): readonly HackBotRecord[] {
  return state.hackBots ?? [];
}

/** Every freighter with its current node, computed from the run clock. */
export function locateHackBots(state: GameState): readonly LocatedHackBot[] {
  return hackBotsOf(state).map((bot) => ({
    ...bot,
    locationNodeId: freighterNodeAt(bot, state.universeEdges, state.elapsedSeconds),
    defaultScriptSource: defaultScriptOf(bot),
    armedScriptSource: armedScriptOf(bot),
  }));
}
