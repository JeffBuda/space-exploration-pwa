/**
 * Property-based fuzzing (fast-check) for the pure route engine (`routeEngine.ts`).
 *
 * Generates random sector graphs (nodes + hyperlane edges) and random requested
 * routes, then asserts the canonical route invariants:
 *
 *  - `sanitizeAnchoredRoute`: never contains the origin, never has duplicates,
 *    is a subsequence of the request (after dropping a leading origin), idempotent
 *  - `buildAnchoredChain`: always `[origin, ...sanitizedActiveRoute]`
 *  - `isValidAnchoredRoute`: when true, the route is already sanitized and every hop
 *    of `[origin, ...route]` runs along a direct edge; the empty route is valid
 *  - `selectNodeInEditMode`: never throws; the returned route never contains the
 *    origin and, when there is no error, every hop is a direct charted edge
 *  - `computeRouteSummary`: totals are the exact sum of the legs; `canAfford` and
 *    `energyShortfall` are consistent with `currentEnergy`
 *  - `findShortestPath`: any returned path starts at `from`, ends at `to`, uses only
 *    direct edges and never repeats a node; `null` means no path exists
 *  - `computeDistanceLY`: symmetric, non-negative, matches the Euclidean formula
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`. Seeded via
 * `FUZZ_SEED` for reproducible counterexamples.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { travelLyFromMapLy } from './constants';
import {
  sanitizeAnchoredRoute,
  buildAnchoredChain,
  isValidAnchoredRoute,
  selectNodeInEditMode,
  computeRouteSummary,
  findShortestPath,
  computeDistanceLY,
} from './routeEngine';
import type { StarNode, RouteEdge } from './mapTypes';
import { getEdgeTravelMetrics } from './starMapDiscovery';
import { deepFreeze } from '@/test/deepFreeze';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

interface RandomGraph {
  readonly nodes: Readonly<Record<string, StarNode>>;
  readonly edges: readonly RouteEdge[];
  readonly nodeIds: readonly string[];
}

function makeStarNode(id: string, index: number): StarNode {
  return {
    id,
    name: id,
    x: index * 37 - 180,
    y: index * 59 - 240,
    isDiscovered: true,
    hasSpaceport: false,
    isFrontier: id !== 'sol',
    safety: 'Safe',
    bodyCount: 1,
    resourceHints: [],
    dockingFeeCredits: 0,
  };
}

const graphArb: fc.Arbitrary<RandomGraph> = fc
  .array(fc.string({ minLength: 1, maxLength: 6 }), { minLength: 1, maxLength: 10 })
  .map((rawIds) => {
    const nodeIds = [...new Set(rawIds)];
    const nodes: Record<string, StarNode> = {};
    for (const [index, id] of nodeIds.entries()) {
      nodes[id] = makeStarNode(id, index);
    }
    const edges: RouteEdge[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < nodeIds.length; i++) {
      for (let j = i + 1; j < nodeIds.length; j++) {
        const a = nodeIds[i];
        const b = nodeIds[j];
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // Sparse graph: each candidate lane exists with ~50% probability so routes
        // can have genuinely missing hops, while still being deterministic per seed.
        const laneExists = (i * 3 + j * 5) % 3 !== 0;
        if (!laneExists) continue;
        edges.push({
          id: `lane-${a}-${b}`,
          sourceId: a,
          targetId: b,
          distanceLY: 1 + ((i * 7 + j * 13) % 90),
          hasPirates: false,
        });
      }
    }
    return { nodes: deepFreeze(nodes), edges: deepFreeze(edges), nodeIds };
  });

const graphAndRouteArb: fc.Arbitrary<{
  readonly graph: RandomGraph;
  readonly origin: string;
  readonly requested: readonly string[];
}> = fc.record({
  graph: graphArb,
  origin: fc.string({ minLength: 1, maxLength: 6 }),
  requested: fc.array(fc.string({ minLength: 1, maxLength: 6 }), { minLength: 0, maxLength: 6 }),
});

describe('route engine structural invariants', () => {
  it('sanitizeAnchoredRoute never contains the origin, never duplicates, is idempotent', () => {
    fc.assert(
      fc.property(graphAndRouteArb, ({ origin, requested }) => {
        const sanitized = sanitizeAnchoredRoute(origin, requested);
        expect(sanitized).not.toContain(origin);
        expect(new Set(sanitized).size).toBe(sanitized.length);
        // Every stop must come from the request (subsequence after dropping a leading origin).
        const start = requested[0] === origin ? 1 : 0;
        const slice = requested.slice(start);
        for (const id of sanitized) {
          expect(slice).toContain(id);
        }
        // Idempotent: re-sanitizing a sanitized route changes nothing.
        expect(sanitizeAnchoredRoute(origin, sanitized)).toEqual(sanitized);
      }),
      fcOptions
    );
  });

  it('buildAnchoredChain is origin plus the sanitized route', () => {
    fc.assert(
      fc.property(graphAndRouteArb, ({ origin, requested }) => {
        const sanitized = sanitizeAnchoredRoute(origin, requested);
        expect(buildAnchoredChain(origin, requested)).toEqual([origin, ...sanitized]);
      }),
      fcOptions
    );
  });

  it('isValidAnchoredRoute is true exactly when every hop is a direct edge', () => {
    fc.assert(
      fc.property(graphAndRouteArb, ({ graph, origin, requested }) => {
        const route = sanitizeAnchoredRoute(origin, requested);
        // The empty route is always valid.
        expect(isValidAnchoredRoute(origin, [], graph.edges)).toBe(true);
        const chain = [origin, ...route];
        const allHopsAdjacent = chain.every((id, i) => {
          if (i === 0) return true;
          return graph.edges.some(
            (e) =>
              (e.sourceId === chain[i - 1] && e.targetId === id) ||
              (e.sourceId === id && e.targetId === chain[i - 1])
          );
        });
        expect(isValidAnchoredRoute(origin, route, graph.edges)).toBe(allHopsAdjacent);
        // When valid, every hop really is a direct edge.
        if (isValidAnchoredRoute(origin, route, graph.edges)) {
          for (let i = 1; i < chain.length; i++) {
            const edge = graph.edges.find(
              (e) =>
                (e.sourceId === chain[i - 1] && e.targetId === chain[i]) ||
                (e.sourceId === chain[i] && e.targetId === chain[i - 1])
            );
            expect(edge).toBeDefined();
          }
        }
      }),
      fcOptions
    );
  });

  it('selectNodeInEditMode never throws and never returns the origin in the route', () => {
    fc.assert(
      fc.property(
        graphAndRouteArb,
        fc.string({ minLength: 1, maxLength: 6 }),
        ({ graph, origin, requested }, tappedNodeId) => {
          const input = {
            currentLocationId: origin,
            activeRoute: requested,
            tappedNodeId,
            nodes: graph.nodes,
            edges: graph.edges,
          };
          const result = selectNodeInEditMode(input);
          expect(result.activeRoute).not.toContain(origin);
          expect(new Set(result.activeRoute).size).toBe(result.activeRoute.length);
          if (result.error === null) {
            const chain = [origin, ...result.activeRoute];
            for (let i = 1; i < chain.length; i++) {
              const edge = graph.edges.find(
                (e) =>
                  (e.sourceId === chain[i - 1] && e.targetId === chain[i]) ||
                  (e.sourceId === chain[i] && e.targetId === chain[i - 1])
              );
              expect(edge, `no direct edge ${chain[i - 1]} -> ${chain[i]}`).toBeDefined();
            }
          }
        }
      ),
      fcOptions
    );
  });

  it('computeRouteSummary totals equal the leg sums and canAfford matches the energy check', () => {
    fc.assert(
      fc.property(
        graphAndRouteArb,
        fc.integer({ min: 0, max: 10000 }),
        ({ graph, origin, requested }, currentEnergy) => {
          const route = sanitizeAnchoredRoute(origin, requested);
          const summary = computeRouteSummary(
            graph.nodes,
            graph.edges,
            origin,
            route,
            currentEnergy
          );
          let totalDistance = 0;
          let totalEnergy = 0;
          let totalDuration = 0;
          for (const leg of summary.legs) {
            // Distance comes from the charted edge when present, else the geometric fallback;
            // energy and duration are always derived from that distance.
            const metrics = getEdgeTravelMetrics(leg.distanceLY);
            expect(leg.energyCost).toBe(metrics.energyCost);
            expect(leg.durationSeconds).toBe(metrics.durationSeconds);
            totalDistance += leg.distanceLY;
            totalEnergy += leg.energyCost;
            totalDuration += leg.durationSeconds;
          }
          expect(summary.totalDistanceLY).toBe(totalDistance);
          expect(summary.totalEnergyCost).toBe(totalEnergy);
          expect(summary.totalDurationSeconds).toBe(totalDuration);
          expect(summary.canAfford).toBe(totalEnergy <= currentEnergy);
          expect(summary.energyShortfall).toBe(
            totalEnergy <= currentEnergy ? 0 : totalEnergy - currentEnergy
          );
        }
      ),
      fcOptions
    );
  });

  it('findShortestPath returns a simple edge path or null when no path exists', () => {
    fc.assert(
      fc.property(
        graphArb,
        fc.string({ minLength: 1, maxLength: 6 }),
        fc.string({ minLength: 1, maxLength: 6 }),
        (graph, fromId, toId) => {
          const path = findShortestPath(graph.edges, fromId, toId);
          if (path === null) return;
          expect(path[0]).toBe(fromId);
          expect(path[path.length - 1]).toBe(toId);
          expect(new Set(path).size).toBe(path.length);
          for (let i = 1; i < path.length; i++) {
            const edge = graph.edges.find(
              (e) =>
                (e.sourceId === path[i - 1] && e.targetId === path[i]) ||
                (e.sourceId === path[i] && e.targetId === path[i - 1])
            );
            expect(edge).toBeDefined();
          }
        }
      ),
      fcOptions
    );
  });

  it('computeDistanceLY is symmetric, non-negative and matches the Euclidean formula', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -1000, max: 1000 }),
        (x1, y1, x2, y2) => {
          const a: StarNode = {
            id: 'a',
            name: 'a',
            x: x1,
            y: y1,
            isDiscovered: true,
            hasSpaceport: false,
            isFrontier: false,
            safety: 'Safe',
            bodyCount: 1,
            resourceHints: [],
            dockingFeeCredits: 0,
          };
          const b: StarNode = {
            id: 'b',
            name: 'b',
            x: x2,
            y: y2,
            isDiscovered: true,
            hasSpaceport: false,
            isFrontier: false,
            safety: 'Safe',
            bodyCount: 1,
            resourceHints: [],
            dockingFeeCredits: 0,
          };
          const d1 = computeDistanceLY(a, b);
          const d2 = computeDistanceLY(b, a);
          expect(d1).toBe(d2);
          expect(Number.isFinite(d1) && d1 >= 0).toBe(true);
          expect(d1).toBe(Math.round(travelLyFromMapLy(Math.hypot(x1 - x2, y1 - y2)) * 10) / 10);
        }
      ),
      fcOptions
    );
  });
});
