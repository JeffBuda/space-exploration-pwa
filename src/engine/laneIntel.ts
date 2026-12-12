/**
 * Pirate lane intel (pure). Which lanes are pirated is a seeded secret; the player only
 * learns it by being ambushed or by a probe flying the lane, and learns a lane is clear by
 * flying it without an ambush. Everything the UI shows about risk comes from here, never
 * from `RouteEdge.hasPirates`.
 */
import { lookup } from '@/lib/records';
import { computePirateToll, findLaneEdge, PIRATE_EDGE_RATE } from './pirates';
import type { ActiveHop, GameState } from './gameStateMachine.types';

export type LaneRisk = 'pirated' | 'clear' | 'unknown';

type LaneIntel = Pick<GameState, 'knownPirateEdgeIds' | 'knownClearEdgeIds'>;

/** What the player knows about a lane: never the seeded truth. */
export function laneRisk(state: LaneIntel, edgeId: string): LaneRisk {
  if (state.knownPirateEdgeIds.includes(edgeId)) return 'pirated';
  return state.knownClearEdgeIds.includes(edgeId) ? 'clear' : 'unknown';
}

/** File a lane under one risk, removing it from the other list so the two never overlap. */
function markLane<T extends LaneIntel>(intel: T, edgeId: string, risk: 'pirated' | 'clear'): T {
  const pirated = risk === 'pirated';
  const keep = pirated ? intel.knownPirateEdgeIds : intel.knownClearEdgeIds;
  const drop = pirated ? intel.knownClearEdgeIds : intel.knownPirateEdgeIds;
  if (keep.includes(edgeId) && !drop.includes(edgeId)) return intel;
  const kept = keep.includes(edgeId) ? keep : [...keep, edgeId];
  const dropped = drop.filter((id) => id !== edgeId);
  return {
    ...intel,
    knownPirateEdgeIds: pirated ? kept : dropped,
    knownClearEdgeIds: pirated ? dropped : kept,
  };
}

/** An ambush on the active hop proves its lane is pirated. */
export function learnAmbush(state: GameState, hop: ActiveHop): GameState {
  const edge = findLaneEdge(state.universeEdges, hop.fromNodeId, hop.toNodeId);
  return edge ? markLane(state, edge.id, 'pirated') : state;
}

/**
 * Finishing a hop teaches that its lane is clear, but only when it truly is and the hop did
 * not start at Sol (a Sol-origin hop is pirate-immune, so it proves nothing). A pirated
 * lane flown while away (no ambush) teaches nothing, and a lane already known pirated stays so.
 */
export function learnHopCompleted(state: GameState, hop: ActiveHop): GameState {
  if (hop.fromNodeId === 'sol') return state;
  const edge = findLaneEdge(state.universeEdges, hop.fromNodeId, hop.toNodeId);
  if (!edge || edge.hasPirates || state.knownPirateEdgeIds.includes(edge.id)) return state;
  return markLane(state, edge.id, 'clear');
}

/** A probe that flew a lane reports its true risk. */
export function learnProbeFlight(
  intel: LaneIntel,
  edge: { readonly id: string; readonly hasPirates: boolean }
): LaneIntel {
  return markLane(intel, edge.id, edge.hasPirates ? 'pirated' : 'clear');
}

export interface RouteRisk {
  /** Legs on lanes the player knows are pirated. */
  readonly pirated: number;
  /** Legs on lanes known clear, plus Sol-origin legs, which are pirate-immune. */
  readonly clear: number;
  readonly unknown: number;
  /** What an ambush would take from the hold right now (`{}` for an empty hold). */
  readonly worstCaseToll: Readonly<Record<string, number>>;
}

interface RouteLegRef {
  readonly fromNodeId: string;
  readonly toNodeId: string;
}

/** Sol-origin legs are always safe; every other leg is what the player has learned of its lane. */
function legRisk(state: GameState, leg: RouteLegRef): LaneRisk {
  if (leg.fromNodeId === 'sol') return 'clear';
  const edge = findLaneEdge(state.universeEdges, leg.fromNodeId, leg.toNodeId);
  return edge ? laneRisk(state, edge.id) : 'unknown';
}

/** The known risk of a planned route, leg by leg. Never reads `RouteEdge.hasPirates`. */
export function routeRisk(state: GameState, legs: readonly RouteLegRef[]): RouteRisk {
  const risks = legs.map((leg) => legRisk(state, leg));
  const count = (risk: LaneRisk) => risks.filter((r) => r === risk).length;
  return {
    pirated: count('pirated'),
    clear: count('clear'),
    unknown: count('unknown'),
    worstCaseToll: computePirateToll(state.cargo),
  };
}

/**
 * The generator's published chance that a lane is pirated: higher when it touches an Unsafe
 * system. This is the prior shown for an unknown lane, never the seeded outcome.
 */
export function lanePriorRate(state: GameState, edgeId: string): number {
  const edge = state.universeEdges.find((e) => e.id === edgeId);
  const unsafe = [edge?.sourceId, edge?.targetId].some(
    (id) => id !== undefined && lookup(state.universeNodes, id)?.safety === 'Unsafe'
  );
  return unsafe ? PIRATE_EDGE_RATE.unsafe : PIRATE_EDGE_RATE.safe;
}
