import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge } from '@/engine/mapTypes';
import { marketAt } from '@/engine/portMarkets';
import { findShortestPath } from '@/engine/routeEngine';
import { getEdgeTravelMetrics, getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { emptyMemory } from '../vm/memory';
import { seededRandom } from '../vm/random/mersenne';
import { runProgram } from '../vm/run';
import {
  NONE,
  boolValue,
  floatValue,
  intValue,
  strValue,
  tupleValue,
  type Value,
} from '../vm/values';
import type { KnownMap } from '../queries/knownMap';
import { hostOf, type HostInput } from './hostScope';

/**
 * Charter S3-3, native queries on the real engine (L8, L3 fog): the answers agree with the engine's own route search,
 * the map a script sees is the fog-of-war subgraph, and scrambling anything the player has not revealed changes no
 * answer. Oracle: the engine's findShortestPath and the energy and seconds of its legs, and the engine's market.
 * Hostile: a hidden id and a nonexistent id answer alike; a script reads a query result through memory, the one
 * channel a run returns through.
 */

const RUNNER = { offlineSeconds: 0, runCount: 0 };
const QUERY_NAMES = ['route_cost', 'route_seconds', 'reachable', 'energy_for'] as const;

function started(): GameState {
  return gameReducer(createInitialGameState('sol-prime-001'), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

/**
 * The state after some exploration: twelve systems revealed, four of them scanned, so some lanes are known and some not.
 * The ship is moved off the start system, so a query that starts from the last spaceport instead gives a different answer.
 */
function explored(state: GameState): GameState {
  const revealed = [
    ...new Set([state.currentLocationId, ...Object.keys(state.universeNodes).slice(0, 12)]),
  ];
  const moved = revealed[3] ?? state.currentLocationId;
  return {
    ...state,
    currentLocationId: moved,
    revealedNodeIds: revealed,
    scannedSystemIds: revealed.slice(0, 4),
  };
}

/** The map a script may see, built with the engine's own fog rule and travel costs. This is the composition step S4 will own. */
function knownMapOf(state: GameState): KnownMap {
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  return {
    systems: Object.values(knownNodes).map((node) => ({
      id: node.id,
      hasSpaceport: node.hasSpaceport,
    })),
    lanes: knownEdges.map((edge) => {
      const metrics = getEdgeTravelMetrics(edge.distanceLY);
      return {
        id: edge.id,
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        energyCost: metrics.energyCost,
        durationSeconds: metrics.durationSeconds,
      };
    }),
  };
}

function inputOf(state: GameState): HostInput {
  return { observation: observe(state, REGISTRY), runner: RUNNER, map: knownMapOf(state) };
}

function answer(state: GameState, name: string, args: readonly string[] = []): Value {
  return hostOf(inputOf(state)).query(name, args);
}

/** The engine's route to a system from here: its total energy, its seconds, or undefined when no known lane path reaches it. */
function engineRoute(
  state: GameState,
  to: string
): { energy: number; seconds: number } | undefined {
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  const path = findShortestPath(knownEdges, state.currentLocationId, to);
  if (path === null) return undefined;
  const legs = path.slice(1).map((next, index) => legOf(knownEdges, path[index] ?? '', next));
  return {
    energy: legs.reduce((sum, leg) => sum + leg.energy, 0),
    seconds: legs.reduce((sum, leg) => sum + leg.seconds, 0),
  };
}

function legOf(
  edges: readonly RouteEdge[],
  from: string,
  to: string
): { energy: number; seconds: number } {
  const edge = edges.find(
    (item) =>
      (item.sourceId === from && item.targetId === to) ||
      (item.sourceId === to && item.targetId === from)
  );
  const metrics = getEdgeTravelMetrics(edge?.distanceLY ?? 0);
  return { energy: metrics.energyCost, seconds: metrics.durationSeconds };
}

describe('charter S3-3: the answers agree with the engine route search (L8)', () => {
  const state = explored(started());
  const revealed = state.revealedNodeIds;

  it('gives route_cost the engine energy of its route, and seconds no more than the engine route', () => {
    revealed.forEach((id) => {
      const expected = engineRoute(state, id);
      const actual = answer(state, 'route_cost', [id]);
      if (expected === undefined) {
        expect(actual).toBe(NONE);
        return;
      }
      expect(actual.type).toBe('tuple');
      const [energy, seconds] = actual.type === 'tuple' ? actual.items : [];
      expect(energy).toEqual(floatValue(expected.energy));
      expect(seconds?.type === 'float' && seconds.value <= expected.seconds).toBe(true);
    });
  });

  it('answers reachable exactly when the engine finds a route', () => {
    revealed.forEach((id) => {
      expect(answer(state, 'reachable', [id])).toEqual(
        boolValue(engineRoute(state, id) !== undefined)
      );
    });
  });

  it('answers route_seconds and energy_for with the same route as route_cost', () => {
    revealed.forEach((id) => {
      const cost = answer(state, 'route_cost', [id]);
      const seconds = cost.type === 'tuple' ? cost.items[1] : NONE;
      const energy = cost.type === 'tuple' ? cost.items[0] : NONE;
      expect(answer(state, 'route_seconds', [id])).toEqual(seconds ?? NONE);
      expect(answer(state, 'energy_for', [id])).toEqual(energy ?? NONE);
    });
  });

  it('gives nearest_port the revealed spaceport with the least engine energy', () => {
    const ports = revealed.filter((id) => state.universeNodes[id]?.hasSpaceport);
    const energies = ports.flatMap((id) => {
      const route = engineRoute(state, id);
      return route === undefined ? [] : [{ id, energy: route.energy }];
    });
    const least = Math.min(...energies.map((item) => item.energy));
    const nearest = answer(state, 'nearest_port');
    expect(nearest.type).toBe('str');
    const nearestId = nearest.type === 'str' ? nearest.value : '';
    expect(energies.find((item) => item.id === nearestId)?.energy).toBe(least);
  });
});

describe('charter S3-3: fog (L8, the same property as S3-1, applied to queries)', () => {
  const state = explored(started());

  const hiddenIds = Object.keys(state.universeNodes).filter(
    (id) => !state.revealedNodeIds.includes(id)
  );

  /** Every hidden system's spaceport flag flipped, every unknown lane longer, every other port's bids doubled. */
  function scrambled(base: GameState): GameState {
    const known = new Set(
      getKnownUniverseSubgraph(
        base.universeNodes,
        base.universeEdges,
        base.revealedNodeIds,
        base.scannedSystemIds,
        base.probeChartedEdgeIds
      ).knownEdges.map((edge) => edge.id)
    );
    const nodes = Object.fromEntries(
      Object.entries(base.universeNodes).map(([id, node]) =>
        hiddenIds.includes(id) ? [id, { ...node, hasSpaceport: !node.hasSpaceport }] : [id, node]
      )
    );
    const edges = base.universeEdges.map((edge) =>
      known.has(edge.id) ? edge : { ...edge, distanceLY: edge.distanceLY + 40 }
    );
    const markets = Object.fromEntries(
      Object.entries(base.portMarkets).map(([systemId, quotes]) => [
        systemId,
        systemId === base.currentLocationId
          ? quotes
          : Object.fromEntries(
              Object.entries(quotes).map(([symbol, quote]) => [
                symbol,
                { ...quote, bid: quote.bid * 2 },
              ])
            ),
      ])
    );
    return { ...base, universeNodes: nodes, universeEdges: edges, portMarkets: markets };
  }

  it('gives every query the same answer after the hidden map is scrambled', () => {
    const allIds = Object.keys(state.universeNodes);
    const asked = (game: GameState) => [
      ...allIds.flatMap((id) => QUERY_NAMES.map((name) => answer(game, name, [id]))),
      answer(game, 'nearest_port'),
      answer(game, 'cargo_value'),
    ];
    expect(asked(scrambled(state))).toEqual(asked(state));
  });

  it('answers a hidden system exactly as a nonexistent one', () => {
    const hidden = hiddenIds[0] ?? '';
    expect(answer(state, 'route_cost', [hidden])).toEqual(answer(state, 'route_cost', ['NOPE']));
    expect(answer(state, 'reachable', [hidden])).toEqual(answer(state, 'reachable', ['NOPE']));
    expect(answer(state, 'energy_for', [hidden])).toEqual(answer(state, 'energy_for', ['NOPE']));
  });
});

describe('charter S3-3: the market a script sees is the port the ship is in (L8)', () => {
  const port = Object.keys(started().portMarkets)[0] ?? '';
  const state: GameState = {
    ...explored(started()),
    currentLocationId: port,
    revealedNodeIds: [port],
    scannedSystemIds: [port],
    gamePhase: 'SPACEPORT_MARKET',
  };
  const quotes = Object.values(marketAt(state.portMarkets, port).prices);
  const [traded] = quotes;

  it('values the hold at the bids of the port the ship is in', () => {
    const withHold: GameState = { ...state, cargo: { [traded?.symbol ?? '']: 3 } };
    expect(answer(withHold, 'cargo_value')).toEqual(intValue(3 * (traded?.bid ?? 0)));
  });

  it('names this port and its bid for a symbol it trades', () => {
    expect(answer(state, 'best_sell', [traded?.symbol ?? ''])).toEqual(
      tupleValue([strValue(port), intValue(traded?.bid ?? 0)])
    );
  });

  it('has no price for a symbol that is not an element', () => {
    expect(answer(state, 'best_sell', ['Zz'])).toBe(NONE);
  });
});

describe('charter S3-3: a script reads a query through memory (L8)', () => {
  it('runs a script that asks energy_for and stores the answer', () => {
    const state = explored(started());
    const target = state.revealedNodeIds.find((id) => id !== state.currentLocationId) ?? '';
    const host = hostOf(inputOf(state));
    const report = runProgram(
      assertAccepted(
        `from pybot.v1 import memory\nfrom pybot.v1 import energy_for\n\ndef main():\n    memory["e"] = energy_for("${target}")\n    return None\n`
      ),
      seededRandom(0),
      emptyMemory(),
      host
    );
    const expected = engineRoute(state, target);
    const stored = report.memory.type === 'dict' ? report.memory.entries.get('e') : undefined;
    expect(stored).toEqual(expected === undefined ? NONE : floatValue(expected.energy));
  });
});

describe('charter S3-4: next_hop is the first step of a known route (L8)', () => {
  const state = explored(started());
  const map = knownMapOf(state);
  const here = state.currentLocationId;
  const neighboursOfHere = map.lanes.flatMap((lane) =>
    lane.sourceId === here ? [lane.targetId] : lane.targetId === here ? [lane.sourceId] : []
  );

  it('names a system one known lane away from the ship for every system it reaches', () => {
    const reached = state.revealedNodeIds.filter(
      (id) => id !== here && engineRoute(state, id) !== undefined
    );
    expect(reached.length).toBeGreaterThan(0);
    reached.forEach((id) => {
      const hop = answer(state, 'next_hop', [id]);
      expect(hop.type).toBe('str');
      expect(neighboursOfHere).toContain(hop.type === 'str' ? hop.value : '');
    });
  });

  it('answers None for the ship own system, a hidden system and a missing one', () => {
    const hidden = Object.keys(state.universeNodes).find(
      (id) => !state.revealedNodeIds.includes(id)
    );
    expect(answer(state, 'next_hop', [here])).toBe(NONE);
    expect(answer(state, 'next_hop', [hidden ?? 'missing'])).toBe(NONE);
    expect(answer(state, 'next_hop', ['no-such-system'])).toBe(NONE);
  });
});
