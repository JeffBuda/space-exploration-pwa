import { describe, it, expect } from 'vitest';
import {
  currentDestinationId,
  legsDoneAfterArrival,
  routeAnchorId,
  computeDistanceLY,
  sanitizeAnchoredRoute,
  buildAnchoredChain,
  findShortestPath,
  selectNodeInEditMode,
  computeRouteSummary,
  removeRouteStopAtIndex,
  deriveActiveTransitVisual,
  computeTransitPose,
} from './routeEngine';
import { GAME_CONSTANTS, UNIVERSE_LAYOUT, lyToCanvasPx } from './constants';
import type { StarNode, RouteEdge } from './mapTypes';
import type { GamePhase } from './gameStateMachine.types';
import { INITIAL_MINIGAMES } from './gameStateMachine.minigames';
import type { MinigamesState } from './minigames/minigame.types';
import { MINIGAME_DEFS } from '@/minigames';

// ── Fixtures ──────────────────────────────────────────────────────────────

function makeNode(id: string, x: number, y: number, overrides: Partial<StarNode> = {}): StarNode {
  return {
    id,
    name: id.toUpperCase(),
    x,
    y,
    isDiscovered: true,
    hasSpaceport: false,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 2,
    resourceHints: ['H', 'He'],
    ...overrides,
  };
}

function makeEdge(id: string, sourceId: string, targetId: string, distanceLY: number): RouteEdge {
  return { id, sourceId, targetId, distanceLY, hasPirates: false };
}

/** Simple 4-node line graph plus an unreachable node. */
function makeGraph(): { nodes: Record<string, StarNode>; edges: RouteEdge[] } {
  const nodes: Record<string, StarNode> = {
    A: makeNode('A', 0, 0),
    B: makeNode('B', 3, 0),
    C: makeNode('C', 6, 0),
    D: makeNode('D', 9, 0),
    Z: makeNode('Z', 100, 100),
  };
  const edges: RouteEdge[] = [
    makeEdge('A-B', 'A', 'B', 12),
    makeEdge('B-C', 'B', 'C', 12),
    makeEdge('C-D', 'C', 'D', 12),
    makeEdge('A-C', 'A', 'C', 32),
  ];
  return { nodes, edges };
}

// ── Constants ─────────────────────────────────────────────────────────────

describe('constants', () => {
  it('converts light-years to canvas pixels, spread by the render-only spacing', () => {
    expect(lyToCanvasPx(5)).toBe(
      5 * GAME_CONSTANTS.PIXELS_PER_LY * GAME_CONSTANTS.MAP_RENDER_SPACING_SCALE
    );
  });

  it('keeps trip distance on the unspread map coordinates', () => {
    expect(computeDistanceLY(makeNode('A', 0, 0), makeNode('B', 30, 40))).toBe(10);
  });

  it('declares a positive energy and time rate per LY', () => {
    expect(GAME_CONSTANTS.ENERGY_PER_LY).toBeGreaterThan(0);
    expect(GAME_CONSTANTS.SECONDS_PER_LY).toBeGreaterThan(0);
  });
});

// ── computeDistanceLY ──────────────────────────────────────────────────────

describe('computeDistanceLY', () => {
  it('converts Euclidean map distance to travel LY, rounded to one decimal', () => {
    const { nodes } = makeGraph();
    const scale = UNIVERSE_LAYOUT.MAP_LY_PER_TRAVEL_LY;
    expect(computeDistanceLY(nodes.A, nodes.B)).toBe(Math.round((3 / scale) * 10) / 10);
    expect(computeDistanceLY(nodes.A, nodes.D)).toBe(Math.round((9 / scale) * 10) / 10);
  });

  it('is symmetric and pure on frozen nodes', () => {
    const { nodes } = makeGraph();
    const frozen = Object.freeze(nodes.A);
    const frozenB = Object.freeze(nodes.B);
    expect(computeDistanceLY(frozen, frozenB)).toBe(computeDistanceLY(frozenB, frozen));
  });
});

// ── sanitizeAnchoredRoute ──────────────────────────────────────────────────

describe('sanitizeAnchoredRoute', () => {
  it('strips a leading currentLocationId at index 0', () => {
    expect(sanitizeAnchoredRoute('A', ['A', 'B', 'C'])).toEqual(['B', 'C']);
  });

  it('keeps the tail when the origin is not present', () => {
    expect(sanitizeAnchoredRoute('A', ['B', 'C'])).toEqual(['B', 'C']);
  });

  it('truncates on a repeated origin / cycle', () => {
    expect(sanitizeAnchoredRoute('A', ['B', 'C', 'A', 'D'])).toEqual(['B', 'C']);
  });

  it('drops duplicate stops', () => {
    expect(sanitizeAnchoredRoute('A', ['B', 'C', 'B', 'D'])).toEqual(['B', 'C']);
  });

  it('does not mutate a frozen input array', () => {
    const frozen = Object.freeze(['A', 'B', 'A', 'C']);
    expect(sanitizeAnchoredRoute('A', frozen)).toEqual(['B']);
    expect(frozen).toEqual(['A', 'B', 'A', 'C']);
  });
});

// ── findShortestPath ───────────────────────────────────────────────────────

describe('findShortestPath', () => {
  it('finds the lowest-energy multi-hop path', () => {
    const { edges } = makeGraph();
    // A-B-C-D costs 3+3+3 = 9 EN; A-C-D costs 8+3 = 11 EN.
    expect(findShortestPath(edges, 'A', 'D')).toEqual(['A', 'B', 'C', 'D']);
  });

  it('returns a single-element path for the same node', () => {
    const { edges } = makeGraph();
    expect(findShortestPath(edges, 'A', 'A')).toEqual(['A']);
  });

  it('returns null for disconnected nodes', () => {
    const { edges } = makeGraph();
    expect(findShortestPath(edges, 'A', 'Z')).toBeNull();
  });

  it('handles bidirectional edges', () => {
    const edges = [makeEdge('A-B', 'A', 'B', 3)];
    expect(findShortestPath(edges, 'B', 'A')).toEqual(['B', 'A']);
  });

  it('does not mutate frozen inputs', () => {
    const { edges } = makeGraph();
    const frozenEdges = Object.freeze(edges.map((e) => Object.freeze(e)));
    findShortestPath(frozenEdges, 'A', 'D');
    expect(frozenEdges).toEqual(edges);
  });
});

// ── selectNodeInEditMode ────────────────────────────────────────────────────

describe('selectNodeInEditMode', () => {
  const baseInput = () => {
    const { nodes, edges } = makeGraph();
    return {
      currentLocationId: 'A',
      activeRoute: ['B', 'C'],
      nodes,
      edges,
    };
  };

  /** Tap each node in order, feeding every result back in like the app does. */
  function tapSequence(taps: readonly string[], start: readonly string[] = []) {
    const { nodes, edges } = makeGraph();
    return taps.reduce<string[]>(
      (route, tappedNodeId) =>
        selectNodeInEditMode({
          currentLocationId: 'A',
          activeRoute: route,
          tappedNodeId,
          nodes,
          edges,
        }).activeRoute,
      [...start]
    );
  }

  it('Hop 1 always starts at currentLocationId', () => {
    const { nodes, edges } = makeGraph();
    const route = tapSequence(['B', 'C', 'D']);
    expect(route).not.toContain('A');
    expect(buildAnchoredChain('A', route)[0]).toBe('A');
    const summary = computeRouteSummary(nodes, edges, 'A', route, 100);
    expect(summary.legs[0].fromNodeId).toBe('A');
    expect(summary.legs[0].toNodeId).toBe('B');
  });

  it('Hop 1 starts at currentLocationId even when a stale route repeats the origin', () => {
    const { nodes, edges } = makeGraph();
    const summary = computeRouteSummary(nodes, edges, 'A', ['A', 'B', 'C'], 100);
    expect(summary.legs.map((l) => [l.fromNodeId, l.toNodeId])).toEqual([
      ['A', 'B'],
      ['B', 'C'],
    ]);
  });

  it('each subsequent hop increments from the previous hop destination', () => {
    const { nodes, edges } = makeGraph();
    const route = tapSequence(['B', 'C', 'D']);
    expect(route).toEqual(['B', 'C', 'D']);
    const { legs } = computeRouteSummary(nodes, edges, 'A', route, 100);
    expect(legs.map((l) => l.legIndex)).toEqual([0, 1, 2]);
    expect(legs[0].fromNodeId).toBe('A');
    for (let i = 1; i < legs.length; i++) {
      expect(legs[i].fromNodeId).toBe(legs[i - 1].toNodeId);
    }
  });

  it('appends a node directly connected to the tail', () => {
    const result = selectNodeInEditMode({ ...baseInput(), tappedNodeId: 'D' });
    expect(result.activeRoute).toEqual(['B', 'C', 'D']);
    expect(result.error).toBeNull();
  });

  it('appends from the origin when the route is empty and the node is adjacent', () => {
    const result = selectNodeInEditMode({ ...baseInput(), activeRoute: [], tappedNodeId: 'B' });
    expect(result.activeRoute).toEqual(['B']);
    expect(result.error).toBeNull();
  });

  it('rejects a node that is not directly connected to the tail without mutating the route', () => {
    // Tail is B; D connects only to C. No auto-bridge through C.
    const input = { ...baseInput(), activeRoute: ['B'] };
    const result = selectNodeInEditMode({ ...input, tappedNodeId: 'D' });
    expect(result.activeRoute).toEqual(['B']);
    expect(result.error).toMatch(/No direct charted hyperlane from B to D/);
    expect(input.activeRoute).toEqual(['B']);
  });

  it('rejects a non-adjacent tap from the origin instead of bridging a path', () => {
    const result = selectNodeInEditMode({ ...baseInput(), activeRoute: [], tappedNodeId: 'D' });
    expect(result.activeRoute).toEqual([]);
    expect(result.error).toMatch(/No direct charted hyperlane from A to D/);
  });

  it('rejects an unconnected node and leaves the route untouched', () => {
    const result = selectNodeInEditMode({ ...baseInput(), tappedNodeId: 'Z' });
    expect(result.activeRoute).toEqual(['B', 'C']);
    expect(result.error).toMatch(/to Z/);
  });

  it('never routes back through the origin to reach a sibling of an earlier stop', () => {
    // Tail B (reached from A); C is adjacent to B so it appends, but A never re-enters.
    const result = selectNodeInEditMode({ ...baseInput(), activeRoute: ['B'], tappedNodeId: 'C' });
    expect(result.activeRoute).toEqual(['B', 'C']);
    expect(result.activeRoute).not.toContain('A');
  });

  it('tapping the current location clears the route', () => {
    const result = selectNodeInEditMode({ ...baseInput(), tappedNodeId: 'A' });
    expect(result.activeRoute).toEqual([]);
    expect(result.error).toBeNull();
  });

  it('tapping the tail node pops only the last stop', () => {
    const result = selectNodeInEditMode({ ...baseInput(), tappedNodeId: 'C' });
    expect(result.activeRoute).toEqual(['B']);
    expect(result.error).toBeNull();
  });

  it('tapping an earlier stop truncates every downstream hop', () => {
    const route = tapSequence(['B', 'C', 'D']);
    const result = selectNodeInEditMode({
      ...baseInput(),
      activeRoute: route,
      tappedNodeId: 'B',
    });
    expect(result.activeRoute).toEqual(['B']);
    expect(result.error).toBeNull();
  });

  it('rejects truncating to a prefix that is not charted from the anchor', () => {
    // Z is unreachable from A. Tapping Z keeps the prefix [Z], which has no
    // charted hop from A, so the route is left unchanged with an error.
    const input = { ...baseInput(), activeRoute: ['Z', 'B'] };
    const result = selectNodeInEditMode({ ...input, tappedNodeId: 'Z' });
    expect(result.activeRoute).toEqual(['Z', 'B']);
    expect(result.error).toMatch(/No direct charted hyperlane from A to Z/);
    expect(input.activeRoute).toEqual(['Z', 'B']);
  });

  it('rejects appending a connected node when an earlier hop is uncharted', () => {
    // Z is unreachable from A, but B-C is charted. The tail connects, yet the
    // chain A -> Z -> B -> C is broken at A -> Z, so nothing changes.
    const input = { ...baseInput(), activeRoute: ['Z', 'B'] };
    const result = selectNodeInEditMode({ ...input, tappedNodeId: 'C' });
    expect(result.activeRoute).toEqual(['Z', 'B']);
    expect(result.error).toMatch(/No direct charted hyperlane from A to Z/);
    expect(input.activeRoute).toEqual(['Z', 'B']);
  });

  it('sanitizes a route that repeats the origin before applying the tap', () => {
    const result = selectNodeInEditMode({
      ...baseInput(),
      activeRoute: ['A', 'B'],
      tappedNodeId: 'C',
    });
    expect(result.activeRoute).toEqual(['B', 'C']);
  });

  it('is pure on frozen inputs', () => {
    const { nodes, edges } = makeGraph();
    const frozenNodes = Object.freeze(
      Object.fromEntries(Object.entries(nodes).map(([k, v]) => [k, Object.freeze(v)]))
    );
    const frozenEdges = Object.freeze(edges.map((e) => Object.freeze(e)));
    const frozenRoute = Object.freeze(['B', 'C']);
    selectNodeInEditMode({
      currentLocationId: 'A',
      activeRoute: frozenRoute,
      tappedNodeId: 'D',
      nodes: frozenNodes,
      edges: frozenEdges,
    });
    expect(frozenRoute).toEqual(['B', 'C']);
  });
});

// ── computeRouteSummary ────────────────────────────────────────────────────

describe('computeRouteSummary', () => {
  it('computes energy (ceil per LY), duration (SECONDS_PER_LY per LY), and affordability', () => {
    const { nodes, edges } = makeGraph();
    const summary = computeRouteSummary(nodes, edges, 'A', ['B', 'C'], 100);

    expect(summary.legs).toHaveLength(2);
    expect(summary.totalDistanceLY).toBe(24);
    expect(summary.totalEnergyCost).toBe(6);
    // 12 LY → 12 min = 720s per leg.
    expect(summary.totalDurationSeconds).toBe(1440);
    expect(summary.canAfford).toBe(true);
    expect(summary.energyShortfall).toBe(0);
  });

  it('reports energy shortfall when energy is insufficient', () => {
    const { nodes, edges } = makeGraph();
    const summary = computeRouteSummary(nodes, edges, 'A', ['B', 'C'], 5);
    expect(summary.canAfford).toBe(false);
    expect(summary.energyShortfall).toBe(1);
  });

  it('uses Math.ceil for integer energy', () => {
    const nodes: Record<string, StarNode> = {
      A: makeNode('A', 0, 0),
      B: makeNode('B', 4.8, 0), // 4.8 LY → ceil(4.8 * 0.25) = 2 EN
    };
    const edges = [makeEdge('A-B', 'A', 'B', 4.8)];
    const summary = computeRouteSummary(nodes, edges, 'A', ['B'], 100);
    expect(summary.totalEnergyCost).toBe(2);
  });

  it('is pure on frozen inputs', () => {
    const { nodes, edges } = makeGraph();
    const frozenNodes = Object.freeze(
      Object.fromEntries(Object.entries(nodes).map(([k, v]) => [k, Object.freeze(v)]))
    );
    const frozenEdges = Object.freeze(edges.map((e) => Object.freeze(e)));
    const frozenRoute = Object.freeze(['B']);
    computeRouteSummary(frozenNodes, frozenEdges, 'A', frozenRoute, 100);
    expect(frozenRoute).toEqual(['B']);
  });
});

// ── removeRouteStopAtIndex ─────────────────────────────────────────────────

describe('removeRouteStopAtIndex', () => {
  it('keeps origin and removes the first stop and everything after', () => {
    expect(removeRouteStopAtIndex(['A', 'B', 'C', 'D'], 0)).toEqual(['A']);
  });

  it('keeps up to and including the stop at the given index', () => {
    expect(removeRouteStopAtIndex(['A', 'B', 'C', 'D'], 1)).toEqual(['A', 'B']);
  });

  it('removes only the tail stop when the last index is given', () => {
    expect(removeRouteStopAtIndex(['A', 'B', 'C', 'D'], 2)).toEqual(['A', 'B', 'C']);
  });

  it('never removes the origin even for a negative index', () => {
    expect(removeRouteStopAtIndex(['A', 'B'], -1)).toEqual(['A']);
  });

  it('returns a single element for a single-element route', () => {
    expect(removeRouteStopAtIndex(['A'], 0)).toEqual(['A']);
  });

  it('does not mutate the input array', () => {
    const frozen = Object.freeze(['A', 'B', 'C']);
    expect(removeRouteStopAtIndex(frozen, 1)).toEqual(['A', 'B']);
    expect(frozen).toEqual(['A', 'B', 'C']);
  });
});

describe('routeAnchorId and currentDestinationId', () => {
  it('starts the course at the leg in flight destination, else at the current system', () => {
    const hop = { fromNodeId: 'A', toNodeId: 'B', remainingSeconds: 5, energyCost: 1 };
    expect(routeAnchorId({ currentLocationId: 'A', activeHop: hop })).toBe('B');
    expect(routeAnchorId({ currentLocationId: 'A', activeHop: null })).toBe('A');
    expect(currentDestinationId({ activeHop: hop })).toBe('B');
    expect(currentDestinationId({ activeHop: null })).toBeNull();
  });
});

describe('legsDoneAfterArrival', () => {
  it('counts the leg just flown while planned stops remain', () => {
    expect(legsDoneAfterArrival(['B', 'C'], undefined)).toBe(1);
    expect(legsDoneAfterArrival(['C'], 1)).toBe(2);
  });

  it('restarts the counter when the final leg completes', () => {
    expect(legsDoneAfterArrival([], 2)).toBe(0);
  });
});

// ── deriveActiveTransitVisual / computeTransitPose ───────────────────────

describe('deriveActiveTransitVisual', () => {
  const hop = (remainingSeconds: number, totalSeconds?: number) => ({
    fromNodeId: 'sol',
    toNodeId: 'aaa',
    remainingSeconds,
    totalSeconds,
    energyCost: 4,
  });
  const ambushRun: MinigamesState = {
    ...INITIAL_MINIGAMES,
    active: {
      kind: 'SIGNAL_JAMMER',
      key: 'k',
      attempt: 1,
      traits: MINIGAME_DEFS.SIGNAL_JAMMER.traits,
    },
  };
  const visual = (
    remainingSeconds: number,
    totalSeconds?: number,
    gamePhase: GamePhase = 'IN_TRANSIT'
  ) =>
    deriveActiveTransitVisual({
      gamePhase,
      activeHop: hop(remainingSeconds, totalSeconds),
      minigames: ambushRun,
    });

  it.each([
    [100, 0],
    [50, 0.5],
    [20, 0.8],
    [0, 1],
  ])('maps %s remaining of 100 to progress %s', (remaining, expected) => {
    expect(visual(remaining, 100)).toEqual({
      fromNodeId: 'sol',
      toNodeId: 'aaa',
      progressRatio: expected,
    });
  });

  it('treats a zero-duration hop as arrived', () => {
    expect(visual(0, 0)?.progressRatio).toBe(1);
  });

  it('clamps out-of-bounds remaining time into 0..1', () => {
    expect(visual(150, 100)?.progressRatio).toBe(0);
    expect(visual(-10, 100)?.progressRatio).toBe(1);
  });

  it('reads a hop without a recorded total (older save) as 0% progress', () => {
    expect(visual(40)?.progressRatio).toBe(0);
  });

  it('also reports a pirate ambush mid-lane', () => {
    expect(visual(50, 100, 'MINIGAME')?.progressRatio).toBe(0.5);
  });

  it('is null in every stationary phase, even if a stale hop lingers', () => {
    const stationary: GamePhase[] = [
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
      'SPACEPORT_MARKET',
      'ORBITING_BODY',
      'LANDED_MINING',
      'END_GAME',
    ];
    for (const gamePhase of stationary) expect(visual(50, 100, gamePhase)).toBeNull();
  });

  it('is null in transit phases that have no active hop', () => {
    expect(
      deriveActiveTransitVisual({
        gamePhase: 'IN_TRANSIT',
        activeHop: null,
        minigames: INITIAL_MINIGAMES,
      })
    ).toBeNull();
  });
});

describe('computeTransitPose', () => {
  const nodes = { a: makeNode('a', 0, 0), b: makeNode('b', 3, 4) };

  it('interpolates canvas position and heading along the lane', () => {
    const pose = computeTransitPose(nodes, { fromNodeId: 'a', toNodeId: 'b', progressRatio: 0.5 });
    expect(pose?.position).toEqual({ x: lyToCanvasPx(1.5), y: lyToCanvasPx(2) });
    expect(pose?.headingDeg).toBeCloseTo(53.13, 1);
    expect(pose?.from).toEqual({ x: 0, y: 0 });
    expect(pose?.to).toEqual({ x: lyToCanvasPx(3), y: lyToCanvasPx(4) });
  });

  it('clamps progress and returns null when an end is off the map', () => {
    const pose = computeTransitPose(nodes, { fromNodeId: 'a', toNodeId: 'b', progressRatio: -1 });
    expect(pose?.position).toEqual({ x: 0, y: 0 });
    expect(
      computeTransitPose(nodes, { fromNodeId: 'a', toNodeId: 'zzz', progressRatio: 0.5 })
    ).toBeNull();
  });
});
