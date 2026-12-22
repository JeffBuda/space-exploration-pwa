import { SECONDS_PER_HOUR, TRANSIT_EXPENSE_CR_PER_HOUR } from '@/engine/constants';
import type { ObservedPrice } from '@/playkit/types';
import { lookup } from '../../lib/records';
import {
  boolValue,
  floatValue,
  intValue,
  NONE,
  strValue,
  tupleValue,
  type Value,
} from '../vm/values';
import type { KnownMap } from './knownMap';
import {
  cheapestRoutes,
  cheapestSafeRoutes,
  firstHopTo,
  firstSafeHopTo,
  isCheaper,
  type Route,
} from './routes';

/**
 * What the queries read: the known map, the system the ship is in, its hold, and the port's quotes. The quotes are
 * empty outside a market, because the port is the only one whose prices the ship has seen (API.md section 3).
 */
export interface QueryWorld {
  readonly map: KnownMap;
  readonly here: string;
  readonly cargo: Readonly<Record<string, number>>;
  readonly quotes: readonly ObservedPrice[];
}

type Answer = (world: QueryWorld, args: readonly string[]) => Value;

interface Found {
  readonly id: string;
  readonly route: Route;
}

const argument = (args: readonly string[]): string => args[0] ?? '';

/** The cheapest route to a system the map knows; a hidden or missing system has none. */
function routeTo(world: QueryWorld, args: readonly string[]): Route | undefined {
  const target = argument(args);
  const known = world.map.systems.some((system) => system.id === target);
  return known ? cheapestRoutes(world.map, world.here).get(target) : undefined;
}

function answerWithRoute(
  world: QueryWorld,
  args: readonly string[],
  build: (route: Route) => Value
): Value {
  const route = routeTo(world, args);
  return route === undefined ? NONE : build(route);
}

function nearer(candidate: Found, current: Found): boolean {
  if (isCheaper(candidate.route, current.route)) return true;
  if (isCheaper(current.route, candidate.route)) return false;
  return candidate.id < current.id;
}

function nearestPort(world: QueryWorld): Value {
  const reach = cheapestRoutes(world.map, world.here);
  const found = world.map.systems.flatMap((system): readonly Found[] => {
    const route = system.hasSpaceport ? reach.get(system.id) : undefined;
    return route === undefined ? [] : [{ id: system.id, route }];
  });
  const best = found.reduce<Found | undefined>(
    (current, candidate) =>
      current === undefined || nearer(candidate, current) ? candidate : current,
    undefined
  );
  return best === undefined ? NONE : strValue(best.id);
}

function quoteBid(world: QueryWorld, symbol: string): number | undefined {
  return world.quotes.find((quote) => quote.symbol === symbol)?.bid;
}

function bestSell(world: QueryWorld, args: readonly string[]): Value {
  const bid = quoteBid(world, argument(args));
  return bid === undefined ? NONE : tupleValue([strValue(world.here), intValue(bid)]);
}

function cargoValue(world: QueryWorld): Value {
  const total = Object.entries(world.cargo).reduce(
    (sum, [symbol, count]: readonly [string, number]) =>
      sum + count * (quoteBid(world, symbol) ?? 0),
    0
  );
  return intValue(total);
}

/** The first system on the cheapest route; None for the ship's own system, a hidden system or an unreachable one. */
function nextHop(world: QueryWorld, args: readonly string[]): Value {
  const target = argument(args);
  const known = world.map.systems.some((system) => system.id === target);
  const hop = known ? firstHopTo(world.map, world.here, target) : undefined;
  return hop === undefined ? NONE : strValue(hop);
}

/** The cheapest pirate-safe route to a system the map knows; a hidden or pirated-only target has none. */
function safeRouteTo(world: QueryWorld, args: readonly string[]): Route | undefined {
  const target = argument(args);
  const known = world.map.systems.some((system) => system.id === target);
  return known ? cheapestSafeRoutes(world.map, world.here).get(target) : undefined;
}

function answerWithSafeRoute(
  world: QueryWorld,
  args: readonly string[],
  build: (route: Route) => Value
): Value {
  const route = safeRouteTo(world, args);
  return route === undefined ? NONE : build(route);
}

/** First hop on the cheapest route avoiding known pirated lanes. */
function safeNextHop(world: QueryWorld, args: readonly string[]): Value {
  const target = argument(args);
  const known = world.map.systems.some((system) => system.id === target);
  const hop = known ? firstSafeHopTo(world.map, world.here, target) : undefined;
  return hop === undefined ? NONE : strValue(hop);
}

/** Upfront transit credit expense for `durationSeconds`, matching `calculateTransitExpenseCredits`. */
function transitExpenseForSeconds(durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  return Math.max(
    1,
    Math.floor((durationSeconds / SECONDS_PER_HOUR) * TRANSIT_EXPENSE_CR_PER_HOUR)
  );
}

/** Upfront transit credit expense for the cheapest known route to `system_id` (or direct hop). */
function transitExpense(world: QueryWorld, args: readonly string[]): Value {
  return answerWithRoute(world, args, (route) => intValue(transitExpenseForSeconds(route.seconds)));
}

const ANSWERS: Readonly<Record<string, Answer>> = Object.freeze({
  route_cost: (world, args) =>
    answerWithRoute(world, args, (route) =>
      tupleValue([floatValue(route.energy), floatValue(route.seconds)])
    ),
  route_seconds: (world, args) =>
    answerWithRoute(world, args, (route) => floatValue(route.seconds)),
  reachable: (world, args) => boolValue(routeTo(world, args) !== undefined),
  energy_for: (world, args) => answerWithRoute(world, args, (route) => floatValue(route.energy)),
  nearest_port: (world) => nearestPort(world),
  best_sell: (world, args) => bestSell(world, args),
  cargo_value: (world) => cargoValue(world),
  next_hop: (world, args) => nextHop(world, args),
  safe_reachable: (world, args) => boolValue(safeRouteTo(world, args) !== undefined),
  safe_next_hop: (world, args) => safeNextHop(world, args),
  safe_energy_for: (world, args) =>
    answerWithSafeRoute(world, args, (route) => floatValue(route.energy)),
  safe_route_seconds: (world, args) =>
    answerWithSafeRoute(world, args, (route) => floatValue(route.seconds)),
  transit_expense: (world, args) => transitExpense(world, args),
});

/**
 * The answer to one native query. The VM has already checked the name and the arguments (LANGUAGE.md section 8); a name
 * with no answer gets None. The answer tests name all eight queries, so that does not happen.
 */
export function answerQuery(world: QueryWorld, name: string, args: readonly string[]): Value {
  const answer = lookup(ANSWERS, name);
  return answer === undefined ? NONE : answer(world, args);
}
