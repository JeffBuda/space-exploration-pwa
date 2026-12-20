import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { KnownLane, KnownMap, KnownSystem } from './knownMap';
import { cheapestRoutes, firstHopTo, type Route } from './routes';

/**
 * Charter S3-3, cheapest known routes (API.md section 3, "route_cost"): the route to a system is the one with the
 * lowest energy, equal energy is broken by travel seconds, lanes run both ways, and a system with no lane path is
 * absent. Oracle (L1): hand-worked graphs. Oracle (L3): an exhaustive search over every simple path, written here
 * independently of the production search, which must agree on every generated graph.
 * Hostile: an unknown start system gives no routes; a self route costs nothing; a diamond whose two paths tie on energy.
 */

const SEED = 20261220;
const RUNS = 120;

const system = (id: string, hasSpaceport = false): KnownSystem => ({ id, hasSpaceport });

const lane = (
  id: string,
  sourceId: string,
  targetId: string,
  energyCost: number,
  durationSeconds: number
): KnownLane => ({ id, sourceId, targetId, energyCost, durationSeconds });

const mapOf = (systems: readonly KnownSystem[], lanes: readonly KnownLane[]): KnownMap => ({
  systems,
  lanes,
});

const routeTo = (routes: ReadonlyMap<string, Route>, id: string): Route | undefined =>
  routes.get(id);

describe('charter S3-3: cheapest routes on hand-worked graphs', () => {
  it('gives the start system a route of zero energy and zero seconds', () => {
    const routes = cheapestRoutes(mapOf([system('A')], []), 'A');
    expect(routeTo(routes, 'A')).toEqual({ energy: 0, seconds: 0 });
  });

  it('sums energy and seconds along a chain', () => {
    const map = mapOf(
      [system('A'), system('B'), system('C')],
      [lane('ab', 'A', 'B', 3, 120), lane('bc', 'B', 'C', 4, 180)]
    );
    expect(routeTo(cheapestRoutes(map, 'A'), 'C')).toEqual({ energy: 7, seconds: 300 });
  });

  it('walks a lane from either end, since a lane is two-way', () => {
    const map = mapOf([system('A'), system('B')], [lane('ab', 'A', 'B', 3, 120)]);
    expect(routeTo(cheapestRoutes(map, 'B'), 'A')).toEqual({ energy: 3, seconds: 120 });
  });

  it('takes the lower energy path even when it takes more seconds', () => {
    const map = mapOf(
      [system('A'), system('B'), system('C'), system('D')],
      [
        lane('ab', 'A', 'B', 1, 600),
        lane('bd', 'B', 'D', 1, 600),
        lane('ac', 'A', 'C', 2, 60),
        lane('cd', 'C', 'D', 2, 60),
      ]
    );
    expect(routeTo(cheapestRoutes(map, 'A'), 'D')).toEqual({ energy: 2, seconds: 1200 });
  });

  it('breaks an energy tie by the fewer travel seconds', () => {
    const map = mapOf(
      [system('A'), system('B'), system('C'), system('D')],
      [
        lane('ab', 'A', 'B', 2, 300),
        lane('bd', 'B', 'D', 2, 300),
        lane('ac', 'A', 'C', 2, 120),
        lane('cd', 'C', 'D', 2, 120),
      ]
    );
    expect(routeTo(cheapestRoutes(map, 'A'), 'D')).toEqual({ energy: 4, seconds: 240 });
  });

  it('leaves out a system no lane path reaches', () => {
    const map = mapOf([system('A'), system('B'), system('Z')], [lane('ab', 'A', 'B', 1, 60)]);
    expect(routeTo(cheapestRoutes(map, 'A'), 'Z')).toBeUndefined();
  });

  it('gives no routes at all when the start system is not in the map', () => {
    const map = mapOf([system('A'), system('B')], [lane('ab', 'A', 'B', 1, 60)]);
    expect(cheapestRoutes(map, 'Q').size).toBe(0);
  });
});

interface Graph {
  readonly systems: readonly string[];
  readonly lanes: readonly (readonly [number, number, number, number])[];
}

const graphArb: fc.Arbitrary<Graph> = fc.integer({ min: 2, max: 6 }).chain((count) =>
  fc.record({
    systems: fc.constant(Array.from({ length: count }, (_, index) => `S${index}`)),
    lanes: fc.array(
      fc.tuple(
        fc.integer({ min: 0, max: count - 1 }),
        fc.integer({ min: 0, max: count - 1 }),
        fc.integer({ min: 1, max: 15 }),
        fc.integer({ min: 1, max: 10 }).map((minutes) => minutes * 60)
      ),
      { maxLength: 12 }
    ),
  })
);

function toMap({ systems, lanes }: Graph): KnownMap {
  return mapOf(
    systems.map((id) => system(id)),
    lanes.map(([from, to, energy, seconds], index) =>
      lane(`l${index}`, `S${from}`, `S${to}`, energy, seconds)
    )
  );
}

/** Every simple path from `from`, as the cheapest (energy, seconds) to each system it reaches. Exponential: small graphs only. */
function exhaustiveRoutes(map: KnownMap, from: string): ReadonlyMap<string, Route> {
  const neighbours = (id: string): readonly { readonly to: string; readonly lane: KnownLane }[] =>
    map.lanes.flatMap((item) => {
      if (item.sourceId === id) return [{ to: item.targetId, lane: item }];
      return item.targetId === id ? [{ to: item.sourceId, lane: item }] : [];
    });
  const better = (candidate: Route, current: Route | undefined): boolean =>
    current === undefined ||
    candidate.energy < current.energy ||
    (candidate.energy === current.energy && candidate.seconds < current.seconds);
  const walk = (
    at: string,
    route: Route,
    visited: ReadonlySet<string>,
    best: ReadonlyMap<string, Route>
  ): ReadonlyMap<string, Route> => {
    const recorded = better(route, best.get(at)) ? new Map([...best, [at, route] as const]) : best;
    return neighbours(at).reduce((acc, { to, lane: edge }) => {
      if (visited.has(to)) return acc;
      const next = {
        energy: route.energy + edge.energyCost,
        seconds: route.seconds + edge.durationSeconds,
      };
      return walk(to, next, new Set([...visited, to]), acc);
    }, recorded);
  };
  return walk(from, { energy: 0, seconds: 0 }, new Set([from]), new Map());
}

describe('charter S3-3: the cheapest-route search agrees with an exhaustive search (L3)', () => {
  it('matches the exhaustive search for every start system on random small graphs', () => {
    fc.assert(
      fc.property(graphArb, (graph) => {
        const map = toMap(graph);
        return graph.systems.every((start) => {
          const fast = cheapestRoutes(map, start);
          const slow = exhaustiveRoutes(map, start);
          return (
            fast.size === slow.size &&
            [...slow].every(([id, route]) => {
              const found = fast.get(id);
              return found?.energy === route.energy && found.seconds === route.seconds;
            })
          );
        });
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });
});

describe('charter S3-4: the first hop of the cheapest route (next_hop)', () => {
  // A diamond: A to D costs 2 energy through B and 4 through C, so the first hop is B whichever way D is reached.
  const diamond = mapOf(
    [system('A'), system('B'), system('C'), system('D')],
    [
      lane('ab', 'A', 'B', 1, 600),
      lane('bd', 'B', 'D', 1, 600),
      lane('ac', 'A', 'C', 2, 60),
      lane('cd', 'C', 'D', 2, 60),
    ]
  );

  it('names the system after the start on the cheapest route', () => {
    expect(firstHopTo(diamond, 'A', 'D')).toBe('B');
    expect(firstHopTo(diamond, 'D', 'A')).toBe('B');
  });

  it('gives a direct neighbour as its own first hop', () => {
    expect(firstHopTo(diamond, 'A', 'C')).toBe('C');
  });

  it('gives no first hop to the start itself, a hidden start, or an unreachable system', () => {
    const islanded = mapOf([system('A'), system('Z')], []);
    expect(firstHopTo(diamond, 'A', 'A')).toBeUndefined();
    expect(firstHopTo(islanded, 'A', 'Z')).toBeUndefined();
    expect(firstHopTo(diamond, 'NOPE', 'D')).toBeUndefined();
  });
});
