/** The checks on the sector itself and on what the player has discovered of it. */
import { isValidAnchoredRoute } from '@/engine/routeEngine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '../records';
import { duplicates, type Check } from './checkTypes';

const exists = (state: GameState, id: string): boolean =>
  lookup(state.universeNodes, id) !== undefined;

const unknownIds = (state: GameState, label: string, ids: readonly string[]): readonly string[] =>
  ids
    .filter((id) => !exists(state, id))
    .map((id) => `${label} lists “${id}”, which is not a system.`);

const edgeIds = (state: GameState): readonly string[] => state.universeEdges.map((edge) => edge.id);

function laneEnds(state: GameState): readonly string[] {
  return state.universeEdges.flatMap((edge) => {
    if (edge.sourceId === edge.targetId) return [`${edge.id} joins ${edge.sourceId} to itself.`];
    return [edge.sourceId, edge.targetId]
      .filter((id) => !exists(state, id))
      .map((id) => `${edge.id} runs to “${id}”, which is not a system.`);
  });
}

function laneLengths(state: GameState): readonly string[] {
  return state.universeEdges
    .filter((edge) => !Number.isFinite(edge.distanceLY) || edge.distanceLY <= 0)
    .map((edge) => `${edge.id} is ${String(edge.distanceLY)} ly long.`);
}

/** Systems no chain of lanes reaches from the first system (Sol, when the sector has one). */
function unreachable(state: GameState): readonly string[] {
  const ids = Object.keys(state.universeNodes);
  const start = exists(state, 'sol') ? 'sol' : ids.at(0);
  if (start === undefined) return ['The sector has no systems.'];
  const seen = new Set<string>([start]);
  let grew = true;
  while (grew) {
    const before = seen.size;
    for (const edge of state.universeEdges) {
      if (seen.has(edge.sourceId)) seen.add(edge.targetId);
      if (seen.has(edge.targetId)) seen.add(edge.sourceId);
    }
    grew = seen.size > before;
  }
  return ids.filter((id) => !seen.has(id)).map((id) => `${id} cannot be reached from ${start}.`);
}

function portsWithoutMarkets(state: GameState): readonly string[] {
  return Object.values(state.universeNodes)
    .filter((node) => node.hasSpaceport && lookup(state.portMarkets, node.id) === undefined)
    .map((node) => `${node.id} has a spaceport but no market.`);
}

function discoveryIds(state: GameState): readonly string[] {
  const lanes = new Set(edgeIds(state));
  const lists = [
    ['Revealed systems', state.revealedNodeIds],
    ['Scanned systems', state.scannedSystemIds],
    ['Visited systems', state.visitedSystemIds],
  ] as const;
  const laneLists = [
    ['Probe-charted lanes', state.probeChartedEdgeIds],
    ['Known pirate lanes', state.knownPirateEdgeIds],
    ['Known clear lanes', state.knownClearEdgeIds],
  ] as const;
  return [
    ...lists.flatMap(([label, ids]) => unknownIds(state, label, ids)),
    ...laneLists.flatMap(([label, ids]) =>
      ids.filter((id) => !lanes.has(id)).map((id) => `${label} lists “${id}”, which is not a lane.`)
    ),
  ];
}

function discoveryOrder(state: GameState): readonly string[] {
  return [
    ...state.scannedSystemIds
      .filter((id) => !state.revealedNodeIds.includes(id))
      .map((id) => `${id} is scanned but not revealed.`),
    ...state.visitedSystemIds
      .filter((id) => !state.revealedNodeIds.includes(id))
      .map((id) => `${id} is visited but not revealed.`),
  ];
}

function laneIntel(state: GameState): readonly string[] {
  const both = state.knownPirateEdgeIds.filter((id) => state.knownClearEdgeIds.includes(id));
  const lanes = state.universeEdges;
  const wrongPirate = state.knownPirateEdgeIds.filter(
    (id) => lanes.find((edge) => edge.id === id)?.hasPirates === false
  );
  const wrongClear = state.knownClearEdgeIds.filter(
    (id) => lanes.find((edge) => edge.id === id)?.hasPirates === true
  );
  return [
    ...both.map((id) => `${id} is known as both pirated and clear.`),
    ...wrongPirate.map((id) => `${id} is known as pirated but has no pirates.`),
    ...wrongClear.map((id) => `${id} is known as clear but has pirates.`),
  ];
}

function whereTheShipIs(state: GameState): readonly string[] {
  const here = state.currentLocationId;
  const orbit = state.selectedBodyId;
  const known = Object.values(state.universeBodies).flat();
  return [
    ...(exists(state, here) ? [] : [`The ship is at “${here}”, which is not a system.`]),
    ...(orbit === null || known.some((body) => body.id === orbit)
      ? []
      : [`The ship is in orbit of “${orbit}”, which is not a body.`]),
  ];
}

function activeRoute(state: GameState): readonly string[] {
  if (state.activeRoute.length === 0) return [];
  return isValidAnchoredRoute(state.currentLocationId, state.activeRoute, state.universeEdges)
    ? []
    : [`The planned route ${state.activeRoute.join(' > ')} is not a chain of lanes from here.`];
}

export const MAP_CHECKS: readonly Check[] = [
  {
    id: 'lane-ids',
    title: 'Lane ids are unique',
    problems: (state) => duplicates(edgeIds(state)).map((id) => `The lane id ${id} is used twice.`),
  },
  { id: 'lane-ends', title: 'Every lane joins two real, different systems', problems: laneEnds },
  { id: 'lane-lengths', title: 'Every lane has a length', problems: laneLengths },
  { id: 'reachable', title: 'Every system can be reached from Sol', problems: unreachable },
  { id: 'port-markets', title: 'Every port has a market', problems: portsWithoutMarkets },
  {
    id: 'discovery-ids',
    title: 'Discovery lists name real systems and lanes',
    problems: discoveryIds,
  },
  {
    id: 'discovery-order',
    title: 'Scanned and visited systems are revealed',
    problems: discoveryOrder,
  },
  { id: 'lane-intel', title: 'What is known about pirates matches the lanes', problems: laneIntel },
  { id: 'ship-place', title: 'The ship is somewhere real', problems: whereTheShipIs },
  { id: 'active-route', title: 'The planned route follows lanes', problems: activeRoute },
];
