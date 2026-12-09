import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { advanceProbesBySeconds, launchProbe } from './probeEngine';
import { resolveOfflineProgression } from './offlineProgression';
import {
  lanePriorRate,
  laneRisk,
  learnAmbush,
  learnHopCompleted,
  learnProbeFlight,
  routeRisk,
} from './laneIntel';
import { computePirateToll, PIRATE_EDGE_RATE } from './pirates';
import type { RouteEdge, StarNode } from './mapTypes';
import { deepFreeze } from '@/test/deepFreeze';

const node = (id: string, x: number, safety: 'Safe' | 'Unsafe' = 'Safe'): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety,
  bodyCount: 1,
  resourceHints: [],
});

const edge = (a: string, b: string, hasPirates: boolean): RouteEdge => ({
  id: `${a}--${b}`,
  sourceId: a,
  targetId: b,
  distanceLY: 4,
  hasPirates,
});

/** sol — a — b — c — d, with a–b and c–d pirated; d is Unsafe. */
const NODES = [node('sol', 0), node('a', 4), node('b', 8), node('c', 12), node('d', 16, 'Unsafe')];
const EDGES = [
  edge('sol', 'a', false),
  edge('a', 'b', true),
  edge('b', 'c', false),
  edge('c', 'd', true),
];

function world(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('lane-intel-seed'),
    gamePhase: 'STAR_SYSTEM_HUB',
    universeNodes: Object.fromEntries(NODES.map((n) => [n.id, n])),
    universeEdges: EDGES,
    revealedNodeIds: ['sol', 'a', 'b', 'c', 'd'],
    scannedSystemIds: ['sol'],
    currentLocationId: 'sol',
    ...overrides,
  };
}

const hop = (from: string, to: string, remainingSeconds = 10) => ({
  fromNodeId: from,
  toNodeId: to,
  remainingSeconds,
  totalSeconds: remainingSeconds,
  energyCost: 1,
});

const inTransit = (from: string, to: string, remainingSeconds = 10): GameState =>
  world({
    gamePhase: 'IN_TRANSIT',
    currentLocationId: from,
    activeHop: hop(from, to, remainingSeconds),
  });

const tick = (seconds: number) => ({
  type: 'TICK' as const,
  payload: { deltaMs: seconds * 1000, deltaSeconds: seconds },
});

describe('laneRisk', () => {
  it('reports only what the player has learned, never the seeded truth', () => {
    const fresh = world();
    expect(EDGES.find((e) => e.id === 'a--b')?.hasPirates).toBe(true);
    expect(laneRisk(fresh, 'a--b')).toBe('unknown');
    expect(laneRisk(fresh, 'b--c')).toBe('unknown');
    const informed = world({ knownPirateEdgeIds: ['a--b'], knownClearEdgeIds: ['b--c'] });
    expect(laneRisk(informed, 'a--b')).toBe('pirated');
    expect(laneRisk(informed, 'b--c')).toBe('clear');
    expect(laneRisk(informed, 'c--d')).toBe('unknown');
  });
});

describe('learning from ambushes and flights', () => {
  it('an ambush marks its lane pirated once', () => {
    const ambushed = gameReducer(inTransit('a', 'b'), tick(1));
    expect(ambushed.gamePhase).toBe('PIRATE_ENCOUNTER');
    expect(ambushed.knownPirateEdgeIds).toEqual(['a--b']);
    expect(learnAmbush(ambushed, hop('a', 'b')).knownPirateEdgeIds).toEqual(['a--b']);
  });

  it('ignores a hop that is not on a lane', () => {
    const state = world();
    expect(learnAmbush(state, hop('a', 'd'))).toBe(state);
    expect(learnHopCompleted(state, hop('a', 'd'))).toBe(state);
  });

  it('finishing a clear non-Sol hop marks the lane clear, and only once', () => {
    const arrived = gameReducer(inTransit('b', 'c', 1), tick(5));
    expect(arrived.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(arrived.knownClearEdgeIds).toEqual(['b--c']);
    expect(learnHopCompleted(arrived, hop('b', 'c')).knownClearEdgeIds).toEqual(['b--c']);
  });

  it('a Sol-origin hop proves nothing', () => {
    const arrived = gameReducer(inTransit('sol', 'a', 1), tick(5));
    expect(arrived.knownClearEdgeIds).toEqual([]);
    expect(arrived.knownPirateEdgeIds).toEqual([]);
  });

  it('a cancelled hop teaches nothing', () => {
    const cancelled = gameReducer(inTransit('b', 'c'), { type: 'CANCEL_HOP' });
    expect(cancelled.knownClearEdgeIds).toEqual([]);
    expect(cancelled.knownPirateEdgeIds).toEqual([]);
  });

  it('an offline arrival on a clear lane is learned; on a pirated lane it teaches nothing', () => {
    const resolve = (from: string, to: string) =>
      resolveOfflineProgression(inTransit(from, to, 30), 120_000, 1_000).state;
    expect(resolve('b', 'c').knownClearEdgeIds).toEqual(['b--c']);
    const skipped = resolve('a', 'b');
    expect(skipped.knownClearEdgeIds).toEqual([]);
    expect(skipped.knownPirateEdgeIds).toEqual([]);
  });

  it('a probe flight reports each lane it flew, pirated or clear', () => {
    const start = deepFreeze(
      world({
        scannedSystemIds: ['sol'],
        revealedNodeIds: ['sol'],
        gamePhase: 'SPACEPORT_WELCOME',
        probes: { recon: 1, survey: 0 },
      })
    );
    const flying = launchProbe(start, 'recon', 'E');
    const after = advanceProbesBySeconds(flying, 100_000);
    expect(after.knownClearEdgeIds).toContain('sol--a');
    expect(after.knownPirateEdgeIds).toContain('a--b');
    expect(after.knownClearEdgeIds).not.toContain('a--b');
  });

  it('learnProbeFlight files an edge under its true risk and never twice', () => {
    const intel = { knownPirateEdgeIds: [] as string[], knownClearEdgeIds: [] as string[] };
    const withPirates = learnProbeFlight(intel, { id: 'x', hasPirates: true });
    expect(withPirates.knownPirateEdgeIds).toEqual(['x']);
    expect(learnProbeFlight(withPirates, { id: 'x', hasPirates: true }).knownPirateEdgeIds).toEqual(
      ['x']
    );
    expect(learnProbeFlight(intel, { id: 'y', hasPirates: false }).knownClearEdgeIds).toEqual([
      'y',
    ]);
  });
});

describe('keeping the two lists apart', () => {
  it('an ambush overrides an earlier clear note, and a known-pirated lane is never re-marked clear', () => {
    const clearNoted = world({ knownClearEdgeIds: ['a--b'] });
    const ambushed = learnAmbush(clearNoted, hop('a', 'b'));
    expect(ambushed.knownPirateEdgeIds).toEqual(['a--b']);
    expect(ambushed.knownClearEdgeIds).toEqual([]);
    const forced = world({
      universeEdges: [edge('a', 'b', false)],
      knownPirateEdgeIds: ['a--b'],
    });
    expect(learnHopCompleted(forced, hop('a', 'b')).knownClearEdgeIds).toEqual([]);
  });

  it('a probe report replaces a contradicting note', () => {
    const intel = { knownPirateEdgeIds: ['x'], knownClearEdgeIds: [] as string[] };
    const reported = learnProbeFlight(intel, { id: 'x', hasPirates: false });
    expect(reported).toEqual({ knownPirateEdgeIds: [], knownClearEdgeIds: ['x'] });
  });
});

describe('new runs', () => {
  it('start with no lane intel, and RESET_NEW_RUN clears it', () => {
    expect(createInitialGameState('s')).toMatchObject({
      knownPirateEdgeIds: [],
      knownClearEdgeIds: [],
    });
    const reset = gameReducer(
      world({
        gamePhase: 'CODEX_VICTORY',
        knownPirateEdgeIds: ['a--b'],
        knownClearEdgeIds: ['b--c'],
      }),
      { type: 'RESET_NEW_RUN' }
    );
    expect(reset.knownPirateEdgeIds).toEqual([]);
    expect(reset.knownClearEdgeIds).toEqual([]);
  });

  it('keep lane intel when continuing in endless mode', () => {
    const continued = gameReducer(
      world({
        gamePhase: 'CODEX_VICTORY',
        knownPirateEdgeIds: ['a--b'],
        knownClearEdgeIds: ['b--c'],
      }),
      { type: 'CONTINUE_ENDLESS_MODE' }
    );
    expect(continued.knownPirateEdgeIds).toEqual(['a--b']);
    expect(continued.knownClearEdgeIds).toEqual(['b--c']);
  });
});

describe('routeRisk', () => {
  const legs = (...ids: string[]) =>
    ids.slice(0, -1).map((from, i) => ({ fromNodeId: from, toNodeId: ids[i + 1] }));
  const known = world({
    knownPirateEdgeIds: ['a--b'],
    knownClearEdgeIds: ['b--c'],
    cargo: { Au: 4, Fe: 10 },
  });

  it('counts each leg by what the player knows, Sol-origin legs counting as clear', () => {
    const risk = routeRisk(known, legs('sol', 'a', 'b', 'c', 'd'));
    expect(risk).toMatchObject({ pirated: 1, clear: 2, unknown: 1 });
  });

  it('never reveals a secretly pirated lane the player has not learned of', () => {
    expect(routeRisk(world(), legs('b', 'a'))).toMatchObject({ pirated: 0, unknown: 1 });
    expect(routeRisk(world(), legs('c', 'd'))).toMatchObject({ pirated: 0, unknown: 1 });
  });

  it('reports the toll an ambush would take from the hold, matching the engine rule', () => {
    expect(routeRisk(known, legs('a', 'b')).worstCaseToll).toEqual(computePirateToll(known.cargo));
    expect(routeRisk(world({ cargo: {} }), legs('a', 'b')).worstCaseToll).toEqual({});
  });

  it('treats a leg with no lane as unknown', () => {
    expect(routeRisk(known, legs('a', 'd'))).toMatchObject({ unknown: 1 });
  });
});

describe('lanePriorRate', () => {
  it('is the safe-lane prior, or the higher one when the lane touches an Unsafe system', () => {
    expect(lanePriorRate(world(), 'a--b')).toBe(PIRATE_EDGE_RATE.safe);
    expect(lanePriorRate(world(), 'c--d')).toBe(PIRATE_EDGE_RATE.unsafe);
  });

  it('falls back to the safe prior for an unknown lane id', () => {
    expect(lanePriorRate(world(), 'x--y')).toBe(PIRATE_EDGE_RATE.safe);
  });
});
