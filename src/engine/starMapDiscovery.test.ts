import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { winAmbush } from '@/test/pirateHelpers';
import {
  GAME_CONSTANTS,
  SAVED_COURSE_SLOT_ID,
  TIME_SKIP_CONFIG,
  UNIVERSE_LAYOUT,
  travelLyFromMapLy,
} from './constants';
import { createInitialGameState } from './gameStateMachine';
import type { GameAction, GameState } from './gameStateMachine.types';
import type { RouteEdge, StarNode } from './mapTypes';
import { planEditModeTap, buildKnownMapView } from '@/lib/knownMap';
import { findShortestPath, selectNodeInEditMode } from './routeEngine';
import { assertValidDiscoveryInvariants } from '@/test/discoveryInvariants';
import {
  DISCOVERY_CONSTANTS,
  applyArrivalDiscovery,
  createInitialDiscoveryState,
  enforceNonOverlappingCoordinates,
  getDirectNeighborIds,
  getEdgeTravelMetrics,
  getKnownUniverseSubgraph,
  getSystemNeighborQuota,
  markSystemVisited,
  revealAdjacentOnSystemScan,
  revealArrivedSystemOnly,
  syncEdgeDistancesToCoordinates,
} from './starMapDiscovery';
import { generateUniverseFromSeed } from './universeGenerator';
import { uiWarpAction } from '@/test/warpAction';
import { gameReducer } from '@/game/gameReducer';

const SEEDS = Array.from({ length: 24 }, (_, i) => `discovery-seed-${i}`);
const SEED = SEEDS[0];

const distance = (a: StarNode, b: StarNode): number => Math.hypot(a.x - b.x, a.y - b.y);

function node(id: string, x: number, y: number): StarNode {
  return {
    id,
    name: id,
    x,
    y,
    isDiscovered: false,
    hasSpaceport: false,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 1,
    resourceHints: [],
  };
}

function edge(sourceId: string, targetId: string, distanceLY = 3): RouteEdge {
  return { id: `${sourceId}--${targetId}`, sourceId, targetId, distanceLY, hasPirates: false };
}

/** A playable HUB state at Sol with the full generated universe, deep-frozen. */
function hubState(seed = SEED): GameState {
  return deepFreeze({ ...createInitialGameState(seed), gamePhase: 'STAR_SYSTEM_HUB' as const });
}

const run = (state: GameState, ...actions: readonly GameAction[]): GameState =>
  actions.reduce(gameReducer, state);

/** Plot one adjacent known system, engage, and tick the hop to completion. */
function hopTo(state: GameState, nodeId: string): GameState {
  const hopEdge = state.universeEdges.find(
    (e) =>
      (e.sourceId === state.currentLocationId && e.targetId === nodeId) ||
      (e.targetId === state.currentLocationId && e.sourceId === nodeId)
  );
  if (!hopEdge) throw new Error(`test setup: no hyperlane to ${nodeId}`);
  const metrics = getEdgeTravelMetrics(hopEdge.distanceLY);
  const tick: GameAction = {
    type: 'TICK',
    payload: { deltaMs: 0, deltaSeconds: metrics.durationSeconds + 1 },
  };
  const underway = run(
    state,
    { type: 'PLOT_ROUTE_NODE', payload: { nodeId } },
    {
      type: 'ENGAGE_WARP',
      payload: { firstLegEnergyCost: metrics.energyCost, firstLegSeconds: metrics.durationSeconds },
    },
    tick
  );
  // A pirated lane ambushes first: evade, then finish the hop.
  return underway.gamePhase === 'MINIGAME' ? run(winAmbush(underway), tick) : underway;
}

/** First Sol neighbor that itself has neighbors beyond what Sol's scan revealed. */
function pickFrontierNeighbor(state: GameState): string {
  const known = new Set(state.revealedNodeIds);
  const id = getDirectNeighborIds('sol', state.universeEdges).find((n) =>
    getDirectNeighborIds(n, state.universeEdges).some((m) => !known.has(m))
  );
  if (!id) throw new Error('test setup: no Sol neighbor with hidden neighbors');
  return id;
}

describe('neighbor quota & determinism', () => {
  it('derives a seeded quota in 1..5 that is stable per (seed, system)', () => {
    for (const seed of SEEDS) {
      for (const id of ['sol', 'sys-001', 'sys-042']) {
        const quota = getSystemNeighborQuota(seed, id);
        expect(Number.isInteger(quota)).toBe(true);
        expect(quota).toBeGreaterThanOrEqual(DISCOVERY_CONSTANTS.MIN_OUTGOING_EDGES);
        expect(quota).toBeLessThanOrEqual(DISCOVERY_CONSTANTS.MAX_OUTGOING_EDGES);
        expect(getSystemNeighborQuota(seed, id)).toBe(quota);
      }
    }
    const quotas = new Set(SEEDS.map((seed) => getSystemNeighborQuota(seed, 'sol')));
    expect(quotas.size).toBeGreaterThan(1);
  });

  it('identical seeds yield identical layouts, edge distances, degrees and scan reveals', () => {
    const a = generateUniverseFromSeed(SEED);
    const b = generateUniverseFromSeed(SEED);
    expect(a).toEqual(b);
    const target = pickFrontierNeighbor(hubState());
    const scan = (u: typeof a) =>
      revealAdjacentOnSystemScan(
        u.universeNodes,
        u.revealedNodeIds,
        u.scannedSystemIds,
        target,
        u.universeEdges
      );
    expect(scan(a)).toEqual(scan(b));
  });

  it('never mutates frozen inputs', () => {
    const u = generateUniverseFromSeed(SEED);
    const nodes = deepFreeze(u.universeNodes);
    const edges = deepFreeze(u.universeEdges);
    const revealed = deepFreeze(u.revealedNodeIds);
    const scanned = deepFreeze(u.scannedSystemIds);
    expect(() => {
      revealArrivedSystemOnly(revealed, 'sys-001');
      revealAdjacentOnSystemScan(nodes, revealed, scanned, 'sol', edges);
      getKnownUniverseSubgraph(nodes, edges, revealed, scanned);
      enforceNonOverlappingCoordinates(nodes);
      syncEdgeDistancesToCoordinates(nodes, edges);
      getDirectNeighborIds('sol', edges);
    }).not.toThrow();
  });
});

describe('starter Sol horizon (1..5 neighbors)', () => {
  it.each(SEEDS)(
    'seed %s starts at Sol, pre-scanned, revealing only its direct neighbors',
    (seed) => {
      const u = generateUniverseFromSeed(seed);
      const solNeighbors = getDirectNeighborIds('sol', u.universeEdges);
      expect(solNeighbors.length).toBeGreaterThanOrEqual(1);
      expect(solNeighbors.length).toBeLessThanOrEqual(5);
      expect(solNeighbors).toHaveLength(getSystemNeighborQuota(u.originalSeed, 'sol'));
      expect(u.scannedSystemIds).toEqual(['sol']);
      expect(u.revealedNodeIds).toEqual(['sol', ...solNeighbors]);
      expect(u.revealedNodeIds.length).toBeLessThan(Object.keys(u.universeNodes).length);
    }
  );

  it('createInitialDiscoveryState matches the generated universe', () => {
    const u = generateUniverseFromSeed(SEED);
    const initial = createInitialDiscoveryState(u.universeEdges);
    expect(initial.revealedNodeIds).toEqual(u.revealedNodeIds);
    expect(initial.scannedSystemIds).toEqual(['sol']);
  });

  it('createInitialGameState exposes the discovery state', () => {
    const state = createInitialGameState(SEED);
    expect(state.scannedSystemIds).toEqual(['sol']);
    expect(state.revealedNodeIds[0]).toBe('sol');
  });
});

describe('sector graph: 1..5 links, connected, varied distances', () => {
  it.each(SEEDS)('seed %s: every system has 1..5 neighbors and is reachable from Sol', (seed) => {
    const u = generateUniverseFromSeed(seed);
    const ids = Object.keys(u.universeNodes);
    for (const id of ids) {
      const degree = getDirectNeighborIds(id, u.universeEdges).length;
      expect(degree, id).toBeGreaterThanOrEqual(1);
      expect(degree, id).toBeLessThanOrEqual(5);
    }
    const reachable = new Set(['sol']);
    for (const target of ids) {
      if (findShortestPath(u.universeEdges, 'sol', target)) reachable.add(target);
    }
    expect(reachable.size).toBe(ids.length);
  });

  it('produces varied edge lengths within 1.8..64 LY (local lanes plus long cluster bridges)', () => {
    const lengths = SEEDS.flatMap((seed) =>
      generateUniverseFromSeed(seed).universeEdges.map((e) => e.distanceLY)
    );
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(DISCOVERY_CONSTANTS.MIN_EDGE_DISTANCE_LY);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(DISCOVERY_CONSTANTS.MAX_EDGE_DISTANCE_LY);
    expect(new Set(lengths).size).toBeGreaterThan(10);
  });
});

describe('non-overlapping coordinates & proportional edge distances', () => {
  it.each(SEEDS)('seed %s: every pair of systems is >= 2.8 LY (67.2px) apart', (seed) => {
    const nodes = Object.values(generateUniverseFromSeed(seed).universeNodes);
    expect(nodes.find((n) => n.id === 'sol')).toMatchObject({ x: 0, y: 0 });
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        expect(distance(nodes[i], nodes[j])).toBeGreaterThanOrEqual(
          DISCOVERY_CONSTANTS.MIN_LAYOUT_SPACING_LY
        );
      }
    }
  });

  it.each(SEEDS)('seed %s: every edge distance equals its drawn endpoint distance', (seed) => {
    const u = generateUniverseFromSeed(seed);
    for (const e of u.universeEdges) {
      const raw = travelLyFromMapLy(
        distance(u.universeNodes[e.sourceId], u.universeNodes[e.targetId])
      );
      const { MIN_EDGE_DISTANCE_LY, MAX_EDGE_DISTANCE_LY } = DISCOVERY_CONSTANTS;
      expect(e.distanceLY).toBe(
        Math.min(MAX_EDGE_DISTANCE_LY, Math.max(MIN_EDGE_DISTANCE_LY, Math.round(raw * 10) / 10))
      );
    }
  });

  it('energy and duration grow monotonically with distance', () => {
    const lengths = SEEDS.flatMap((seed) =>
      generateUniverseFromSeed(seed).universeEdges.map((e) => e.distanceLY)
    );
    const metrics = lengths.map(getEdgeTravelMetrics);
    for (const a of metrics) {
      expect(a.energyCost).toBe(Math.ceil(a.distanceLY * GAME_CONSTANTS.ENERGY_PER_LY));
      expect(a.durationSeconds % 60).toBe(0);
      for (const b of metrics.slice(0, 40)) {
        if (a.distanceLY < b.distanceLY) {
          expect(a.energyCost).toBeLessThanOrEqual(b.energyCost);
          expect(a.durationSeconds).toBeLessThanOrEqual(b.durationSeconds);
        }
      }
    }
    expect(new Set(metrics.map((m) => m.durationSeconds)).size).toBeGreaterThan(2);
  });

  it('enforceNonOverlappingCoordinates separates stacked nodes, keeps Sol fixed, is idempotent', () => {
    const stacked = deepFreeze({
      sol: node('sol', 0, 0),
      a: node('a', 0.2, 0.1),
      b: node('b', 0.2, 0.1),
      c: node('c', 5, 5),
    });
    const spaced = enforceNonOverlappingCoordinates(stacked);
    expect(spaced.sol).toMatchObject({ x: 0, y: 0 });
    const list = Object.values(spaced);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        expect(distance(list[i], list[j])).toBeGreaterThanOrEqual(2.8);
      }
    }
    expect(enforceNonOverlappingCoordinates(spaced)).toEqual(spaced);
    expect(stacked.a).toMatchObject({ x: 0.2, y: 0.1 });
  });

  it('syncEdgeDistancesToCoordinates converts map length to travel LY and clamps to the lane limits', () => {
    const scale = UNIVERSE_LAYOUT.MAP_LY_PER_TRAVEL_LY;
    const nodes = deepFreeze({
      a: node('a', 0, 0),
      b: node('b', 3 * scale, 4 * scale),
      c: node('c', 0.5, 0),
      far: node('far', 1000 * scale, 0),
    });
    const edges = deepFreeze([
      edge('a', 'b', 99),
      edge('a', 'c', 99),
      edge('a', 'far', 1),
      edge('a', 'ghost', 7),
    ]);
    const synced = syncEdgeDistancesToCoordinates(nodes, edges);
    expect(synced.map((e) => e.distanceLY)).toEqual([
      5,
      DISCOVERY_CONSTANTS.MIN_EDGE_DISTANCE_LY,
      DISCOVERY_CONSTANTS.MAX_EDGE_DISTANCE_LY,
      7,
    ]);
  });
});

describe('arrival vs scan visibility', () => {
  it('revealArrivedSystemOnly adds exactly the arrived system', () => {
    const revealed = deepFreeze(['sol', 'a']);
    expect(revealArrivedSystemOnly(revealed, 'b')).toEqual(['sol', 'a', 'b']);
    expect(revealArrivedSystemOnly(revealed, 'a')).toEqual(['sol', 'a']);
  });

  it('arriving via TICK exposes only the arrival; scanning reveals its 1..5 neighbors for 5 EN', () => {
    const start = hubState();
    const target = pickFrontierNeighbor(start);
    const arrived = hopTo(start, target);
    expect(arrived.currentLocationId).toBe(target);
    expect(arrived.revealedNodeIds).toEqual(start.revealedNodeIds);
    expect(arrived.scannedSystemIds).toEqual(['sol']);
    const hidden = getDirectNeighborIds(target, arrived.universeEdges).filter(
      (id) => !arrived.revealedNodeIds.includes(id)
    );
    expect(hidden.length).toBeGreaterThan(0);

    const scanned = run(arrived, { type: 'SCAN_CURRENT_SYSTEM' });
    expect(scanned.currentEnergy).toBe(arrived.currentEnergy - 5);
    expect(scanned.scannedSystemIds).toEqual(['sol', target]);
    const neighbors = getDirectNeighborIds(target, scanned.universeEdges);
    expect(neighbors.length).toBeGreaterThanOrEqual(1);
    expect(neighbors.length).toBeLessThanOrEqual(5);
    for (const id of neighbors) expect(scanned.revealedNodeIds).toContain(id);
    const { knownEdges } = getKnownUniverseSubgraph(
      scanned.universeNodes,
      scanned.universeEdges,
      scanned.revealedNodeIds,
      scanned.scannedSystemIds
    );
    for (const id of neighbors) {
      expect(knownEdges.some((e) => e.sourceId === id || e.targetId === id)).toBe(true);
    }
  });

  it('time-skip arrival also exposes only the arrival', () => {
    const start = hubState();
    const target = pickFrontierNeighbor(start);
    const plotted = run(start, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: target } });
    let arrived = run(plotted, uiWarpAction(plotted));
    for (let clicks = 0; clicks < 500 && arrived.currentLocationId !== target; clicks++) {
      arrived = run(arrived, {
        type: 'TIME_SKIP_CLICK',
        payload: { comboTier: TIME_SKIP_CONFIG.maxTier },
      });
    }
    expect(arrived.currentLocationId).toBe(target);
    expect(arrived.revealedNodeIds).toEqual(start.revealedNodeIds);
  });

  it('scanning an unknown, unrevealed or already-scanned system leaves state untouched', () => {
    const state = deepFreeze({ ...createInitialGameState(SEED), currentEnergy: 50 });
    const unrevealed = Object.keys(state.universeNodes).find(
      (id) => !state.revealedNodeIds.includes(id)
    ) as string;
    for (const frontierNodeId of ['no-such-node', '', 'constructor', unrevealed, 'sol']) {
      const next = gameReducer(state, {
        type: 'CHART_FRONTIER_EDGE',
        payload: { frontierNodeId },
      });
      expect(next).toBe(state);
    }
    const ghost = revealAdjacentOnSystemScan(
      state.universeNodes,
      state.revealedNodeIds,
      state.scannedSystemIds,
      'no-such-node',
      state.universeEdges
    );
    expect(ghost.revealedNodeIds).toEqual(state.revealedNodeIds);
    expect(ghost.newlyRevealedIds).toEqual([]);
    for (const id of ghost.revealedNodeIds) expect(state.universeNodes[id]).toBeDefined();
  });

  it('refuses a scan the ship cannot afford', () => {
    const start = hubState();
    const target = pickFrontierNeighbor(start);
    const poor = { ...hopTo(start, target), currentEnergy: 4 };
    expect(gameReducer(poor, { type: 'SCAN_CURRENT_SYSTEM' })).toBe(poor);
  });
});

describe('strict known-node pathfinding', () => {
  /** Sol → A (scanned remotely) so that A's neighbor B is known but not adjacent to Sol. */
  function chartedWorld() {
    const start = hubState();
    const a = pickFrontierNeighbor(start);
    const scanned = run(start, { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: a } });
    const b = getDirectNeighborIds(a, start.universeEdges).find(
      (id) => !start.revealedNodeIds.includes(id)
    ) as string;
    return { state: scanned, a, b };
  }

  it('plots multi-hop paths hop by hop and backtracks across the known subgraph', () => {
    const { state, a, b } = chartedWorld();
    const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
      state.universeNodes,
      state.universeEdges,
      state.revealedNodeIds,
      state.scannedSystemIds
    );
    const tap = (currentLocationId: string, activeRoute: string[], tappedNodeId: string) =>
      selectNodeInEditMode({
        currentLocationId,
        activeRoute,
        tappedNodeId,
        nodes: { ...knownNodes },
        edges: knownEdges,
      });

    // b is two hops from Sol: a direct tap is rejected, tapping a then b plots Sol → a → b.
    expect(tap('sol', [], b).error).not.toBeNull();
    const first = tap('sol', [], a);
    const outbound = tap('sol', first.activeRoute, b);
    expect(outbound.error).toBeNull();
    expect(outbound.activeRoute).toEqual([a, b]);

    const there = hopTo(hopTo(state, a), b);
    expect(there.currentLocationId).toBe(b);
    const stepBack = tap(b, [], a);
    const back = tap(b, stepBack.activeRoute, 'sol');
    expect(back.error).toBeNull();
    expect(back.activeRoute).toEqual([a, 'sol']);
  });

  it('rejects selecting or plotting any unrevealed system', () => {
    const state = hubState();
    const hidden = Object.keys(state.universeNodes).find(
      (id) => !state.revealedNodeIds.includes(id)
    ) as string;
    const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
      state.universeNodes,
      state.universeEdges,
      state.revealedNodeIds,
      state.scannedSystemIds
    );
    const selection = selectNodeInEditMode({
      currentLocationId: 'sol',
      activeRoute: [],
      tappedNodeId: hidden,
      nodes: { ...knownNodes },
      edges: knownEdges,
    });
    expect(selection.error).not.toBeNull();
    expect(selection.activeRoute).toEqual([]);
    expect(findShortestPath(knownEdges, 'sol', hidden)).toBeNull();

    const plotted = gameReducer(state, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: hidden } });
    expect(plotted).toBe(state);
  });

  it('ENGAGE_WARP refuses a route whose first leg is not a known hyperlane', () => {
    const state = hubState();
    const hidden = Object.keys(state.universeNodes).find(
      (id) => !state.revealedNodeIds.includes(id)
    ) as string;
    const forged = { ...state, activeRoute: [hidden] };
    const next = gameReducer(forged, {
      type: 'ENGAGE_WARP',
      payload: { firstLegEnergyCost: 5, firstLegSeconds: 60 },
    });
    expect(next).toBe(forged);
  });

  it('LOAD_ROUTE_SLOT rejects a saved route through unrevealed systems', () => {
    const state = hubState();
    const hidden = Object.keys(state.universeNodes).find(
      (id) => !state.revealedNodeIds.includes(id)
    ) as string;
    const withSlot = { ...state, routeSlots: { [SAVED_COURSE_SLOT_ID]: [hidden] } };
    expect(gameReducer(withSlot, { type: 'LOAD_ROUTE_SLOT' })).toBe(withSlot);
  });
});

describe('known universe subgraph', () => {
  it('filters nodes and edges strictly to revealed systems', () => {
    const u = generateUniverseFromSeed(SEED);
    const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
      deepFreeze(u.universeNodes),
      deepFreeze(u.universeEdges),
      u.revealedNodeIds,
      u.scannedSystemIds
    );
    expect(Object.keys(knownNodes).sort()).toEqual([...u.revealedNodeIds].sort());
    const known = new Set(u.revealedNodeIds);
    for (const e of knownEdges) {
      expect(known.has(e.sourceId) && known.has(e.targetId)).toBe(true);
    }
    expect(getKnownUniverseSubgraph(u.universeNodes, u.universeEdges, [], [])).toEqual({
      knownNodes: {},
      knownEdges: [],
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Frontier / charted-lane regression: visited systems are never [FRONTIER] and
// lanes out of an unscanned system stay uncharted until it is scanned.
// ═════════════════════════════════════════════════════════════════════════════

describe('frontier state & uncharted lanes regression', () => {
  /**
   * Sol (scanned) reveals A and B, which share a cross-lane A—B. A also leads to C.
   *   sol — a, sol — b, a — b, a — c
   */
  function crossLaneWorld(): { state: GameState; a: string; b: string; c: string } {
    const frontier = (id: string): StarNode => ({ ...node(id, 0, 0), isFrontier: true });
    const sol: StarNode = { ...node('sol', 0, 0), isDiscovered: true, hasSpaceport: true };
    const universeNodes = { sol, a: frontier('a'), b: frontier('b'), c: frontier('c') };
    const universeEdges = [edge('sol', 'a'), edge('sol', 'b'), edge('a', 'b'), edge('a', 'c')];
    const state = deepFreeze<GameState>({
      ...createInitialGameState(SEED),
      gamePhase: 'STAR_SYSTEM_HUB',
      universeNodes,
      universeEdges,
      universeBodies: {},
      revealedNodeIds: ['sol', 'a', 'b'],
      scannedSystemIds: ['sol'],
      currentLocationId: 'sol',
    });
    return { state, a: 'a', b: 'b', c: 'c' };
  }

  const known = (s: GameState) =>
    getKnownUniverseSubgraph(
      s.universeNodes,
      s.universeEdges,
      s.revealedNodeIds,
      s.scannedSystemIds
    );

  const hasLane = (s: GameState, x: string, y: string) =>
    known(s).knownEdges.some(
      (e) => (e.sourceId === x && e.targetId === y) || (e.sourceId === y && e.targetId === x)
    );

  it('arriving at a frontier node clears isFrontier and sets isDiscovered', () => {
    const { state, a } = crossLaneWorld();
    expect(state.universeNodes[a].isFrontier).toBe(true);
    const arrived = hopTo(state, a);
    expect(arrived.currentLocationId).toBe(a);
    expect(arrived.universeNodes[a].isFrontier).toBe(false);
    expect(arrived.universeNodes[a].isDiscovered).toBe(true);
    expect(arrived.scannedSystemIds).not.toContain(a);
    // Neighbors the player has not visited are untouched.
    expect(arrived.universeNodes.b.isFrontier).toBe(true);
    expect(() => assertValidDiscoveryInvariants(arrived)).not.toThrow();
    expect(buildKnownMapView(arrived).nodes[a].isFrontier).toBe(false);
  });

  it('keeps the cross-lane A—B hidden and unroutable until A is scanned', () => {
    const { state, a, b } = crossLaneWorld();
    expect(hasLane(state, 'sol', a)).toBe(true);
    expect(hasLane(state, 'sol', b)).toBe(true);
    expect(hasLane(state, a, b)).toBe(false);
    const arrived = hopTo(state, a);
    expect(hasLane(arrived, a, b)).toBe(false);
    expect(findShortestPath(known(arrived).knownEdges, a, b)?.join('>')).toBe(
      ['a', 'sol', 'b'].join('>')
    );
  });

  it('rejects plotting a route out of an unscanned system', () => {
    const { state, a, b } = crossLaneWorld();
    const arrived = hopTo(state, a);
    const { nodes, edges } = buildKnownMapView(arrived);
    const tap = selectNodeInEditMode({
      currentLocationId: a,
      activeRoute: [],
      tappedNodeId: b,
      nodes,
      edges,
    });
    expect(tap.error).not.toBeNull();
    expect(tap.activeRoute).toEqual([]);
    expect(gameReducer(arrived, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: b } })).toBe(arrived);
    expect(gameReducer(arrived, { type: 'TAP_ROUTE_NODE', payload: { nodeId: b } })).toBe(arrived);
    const forged = { ...arrived, activeRoute: [b] };
    expect(
      gameReducer(forged, {
        type: 'ENGAGE_WARP',
        payload: { firstLegEnergyCost: 5, firstLegSeconds: 60 },
      })
    ).toBe(forged);
  });

  it('scanning A costs 5 EN, marks A scanned, and charts A—B so it becomes routable', () => {
    const { state, a, b, c } = crossLaneWorld();
    const arrived = hopTo(state, a);
    const scanned = run(arrived, { type: 'SCAN_CURRENT_SYSTEM' });
    expect(scanned.currentEnergy).toBe(arrived.currentEnergy - 5);
    expect(scanned.scannedSystemIds).toContain(a);
    expect(scanned.universeNodes[a].isFrontier).toBe(false);
    expect(scanned.universeNodes[a].isDiscovered).toBe(true);
    expect(scanned.revealedNodeIds).toContain(c);
    expect(hasLane(scanned, a, b)).toBe(true);
    expect(hasLane(scanned, a, c)).toBe(true);
    expect(() => assertValidDiscoveryInvariants(scanned)).not.toThrow();

    const plotted = run(scanned, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: b } });
    expect(plotted.activeRoute).toEqual([b]);
    expect(planEditModeTap(scanned, b).error).toBeNull();
  });

  it('CHART_FRONTIER_EDGE on a remote frontier also clears its frontier flag', () => {
    const { state, a } = crossLaneWorld();
    const charted = run(state, { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: a } });
    expect(charted.scannedSystemIds).toContain(a);
    expect(charted.universeNodes[a].isFrontier).toBe(false);
    expect(charted.universeNodes[a].isDiscovered).toBe(true);
    expect(buildKnownMapView(charted).nodes[a].isFrontier).toBe(false);
  });

  it('never renders the current system as frontier, even for a stale flag', () => {
    const { state, a } = crossLaneWorld();
    const stale = { ...state, currentLocationId: a, revealedNodeIds: [...state.revealedNodeIds] };
    expect(stale.universeNodes[a].isFrontier).toBe(true);
    expect(buildKnownMapView(stale).nodes[a].isFrontier).toBe(false);
    expect(buildKnownMapView(stale).nodes.b.isFrontier).toBe(true);
  });

  it('assertValidDiscoveryInvariants flags each violation', () => {
    const { state, a } = crossLaneWorld();
    expect(() => assertValidDiscoveryInvariants(state)).not.toThrow();
    const at = (patch: Partial<GameState>) => ({ ...state, ...patch });
    expect(() => assertValidDiscoveryInvariants(at({ currentLocationId: a }))).toThrow(
      /isFrontier/
    );
    expect(() =>
      assertValidDiscoveryInvariants(at({ currentLocationId: 'c', revealedNodeIds: ['sol'] }))
    ).toThrow(/revealedNodeIds/);
    expect(() => assertValidDiscoveryInvariants(at({ scannedSystemIds: ['sol', a] }))).toThrow(
      /Scanned system "a"/
    );
    const undiscovered = {
      ...state.universeNodes,
      sol: { ...state.universeNodes.sol, isDiscovered: false },
    };
    expect(() => assertValidDiscoveryInvariants(at({ universeNodes: undiscovered }))).toThrow(
      /isDiscovered/
    );
  });

  it('markSystemVisited / applyArrivalDiscovery are pure and idempotent', () => {
    const { state, a } = crossLaneWorld();
    const once = applyArrivalDiscovery(state.universeNodes, state.revealedNodeIds, a);
    expect(once.universeNodes[a]).toMatchObject({ isDiscovered: true, isFrontier: false });
    expect(once.universeNodes).not.toBe(state.universeNodes);
    expect(state.universeNodes[a].isFrontier).toBe(true);
    expect(markSystemVisited(once.universeNodes, a)).toBe(once.universeNodes);
    expect(markSystemVisited(state.universeNodes, 'ghost')).toBe(state.universeNodes);
  });
});
