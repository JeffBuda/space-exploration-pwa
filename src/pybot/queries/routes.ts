import type { KnownLane, KnownMap } from './knownMap';

/** The total energy and travel seconds of one route (API.md section 3). */
export interface Route {
  readonly energy: number;
  readonly seconds: number;
}

/** A settled route, with the first system after the start on it (S3-4's `next_hop`); the start has none. */
interface Reach extends Route {
  readonly first: string | undefined;
}

const START: Reach = Object.freeze({ energy: 0, seconds: 0, first: undefined });

/** The cheaper route: less energy, and on a tie, fewer seconds. Each leg adds to both, so the order survives the sums. */
export function isCheaper(candidate: Route, current: Route): boolean {
  return (
    candidate.energy < current.energy ||
    (candidate.energy === current.energy && candidate.seconds < current.seconds)
  );
}

type Frontier = ReadonlyMap<string, Reach>;
type Leg = readonly [to: string, lane: KnownLane];

function legsFrom(map: KnownMap, id: string): readonly Leg[] {
  return map.lanes.flatMap((lane): readonly Leg[] => {
    if (lane.sourceId === id) return [[lane.targetId, lane]];
    return lane.targetId === id ? [[lane.sourceId, lane]] : [];
  });
}

function cheapestOpen(frontier: Frontier): readonly [string, Reach] | undefined {
  return [...frontier].reduce<readonly [string, Reach] | undefined>(
    (best, [id, route]: readonly [string, Reach]) =>
      best === undefined || isCheaper(route, best[1]) ? [id, route] : best,
    undefined
  );
}

function offer(frontier: Frontier, to: string, candidate: Reach): Frontier {
  const known = frontier.get(to);
  return known === undefined || isCheaper(candidate, known)
    ? new Map([...frontier, [to, candidate]])
    : frontier;
}

function relaxLeg(
  open: Frontier,
  settledNow: ReadonlyMap<string, Reach>,
  route: Reach,
  [to, lane]: Leg
): Frontier {
  return settledNow.has(to) ? open : offer(open, to, extend(route, to, lane));
}

function extend(route: Reach, to: string, lane: KnownLane): Reach {
  return {
    energy: route.energy + lane.energyCost,
    seconds: route.seconds + lane.durationSeconds,
    first: route.first ?? to,
  };
}

/**
 * Dijkstra's search over the known lanes, ordered by (energy, seconds). It is written as recursion over immutable maps,
 * so PyBot's core keeps no loop and no mutation (QUALITY.md). A system is settled once its cheapest route is known.
 */
function settle(
  map: KnownMap,
  frontier: Frontier,
  settled: ReadonlyMap<string, Reach>
): ReadonlyMap<string, Reach> {
  const next = cheapestOpen(frontier);
  if (next === undefined) return settled;
  const [id, route] = next;
  const nowSettled: ReadonlyMap<string, Reach> = new Map([...settled, [id, route]]);
  const open: Frontier = new Map(
    [...frontier].filter(([key]: readonly [string, Route]) => key !== id)
  );
  const relaxed = legsFrom(map, id).reduce(
    (acc: Frontier, leg: Leg) => relaxLeg(acc, nowSettled, route, leg),
    open
  );
  return settle(map, relaxed, nowSettled);
}

function reachesFrom(map: KnownMap, from: string): ReadonlyMap<string, Reach> {
  const known = map.systems.some((system) => system.id === from);
  return known ? settle(map, new Map([[from, START]]), new Map()) : new Map();
}

/**
 * The cheapest route from `from` to every system it reaches over the known lanes. A start system the map does not know
 * has no routes at all, so a hidden start gives the same answer as a missing one.
 */
export function cheapestRoutes(map: KnownMap, from: string): ReadonlyMap<string, Route> {
  return new Map([...reachesFrom(map, from)].map(routeEntry));
}

function routeEntry([id, reach]: readonly [string, Reach]): readonly [string, Route] {
  return [id, { energy: reach.energy, seconds: reach.seconds }];
}

/** The first system after `from` on the cheapest route to `target`; undefined when there is no such route or it is `from`. */
export function firstHopTo(map: KnownMap, from: string, target: string): string | undefined {
  return reachesFrom(map, from).get(target)?.first;
}

/** A map view excluding lanes already known by the player to be pirated. */
export function withoutPirateLanes(map: KnownMap): KnownMap {
  return {
    systems: map.systems,
    lanes: map.lanes.filter((lane) => lane.pirated !== true),
  };
}

/** The cheapest route from `from` to every system reachable without crossing a known pirated lane. */
export function cheapestSafeRoutes(map: KnownMap, from: string): ReadonlyMap<string, Route> {
  return cheapestRoutes(withoutPirateLanes(map), from);
}

/** The first hop on the cheapest route avoiding known pirated lanes; undefined when none exists. */
export function firstSafeHopTo(map: KnownMap, from: string, target: string): string | undefined {
  return firstHopTo(withoutPirateLanes(map), from, target);
}
