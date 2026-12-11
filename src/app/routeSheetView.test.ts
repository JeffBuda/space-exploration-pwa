import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge, RouteLeg, RouteSummary, StarNode } from '@/engine/mapTypes';
import { buildRouteSheetView } from './routeSheetView';

const node = (id: string): StarNode => ({
  id,
  name: id.toUpperCase(),
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});
const edge = (a: string, b: string, hasPirates: boolean): RouteEdge => ({
  id: `${a}--${b}`,
  sourceId: a,
  targetId: b,
  distanceLY: 2,
  hasPirates,
});
const leg = (from: string, to: string, index: number): RouteLeg => ({
  legIndex: index,
  fromNodeId: from,
  toNodeId: to,
  toNodeName: to.toUpperCase(),
  distanceLY: 2,
  energyCost: 2,
  durationSeconds: 90,
});
const summaryOf = (legs: RouteLeg[], canAfford = true): RouteSummary => ({
  legs,
  totalDistanceLY: legs.length * 2,
  totalEnergyCost: legs.length * 2,
  totalDurationSeconds: legs.length * 90,
  canAfford,
  energyShortfall: canAfford ? 0 : 7.2,
});

function world(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('route-sheet'),
    universeNodes: Object.fromEntries(['sol', 'a', 'b', 'c'].map((id) => [id, node(id)])),
    universeEdges: [edge('sol', 'a', false), edge('a', 'b', true), edge('b', 'c', false)],
    currentEnergy: 50,
    cargo: { Au: 4 },
    ...overrides,
  };
}

describe('buildRouteSheetView', () => {
  it('is null when nothing is planned', () => {
    expect(buildRouteSheetView(world(), summaryOf([]))).toBeNull();
  });

  it('says "Safe lanes" with no stakes when every leg is known clear', () => {
    const view = buildRouteSheetView(world(), summaryOf([leg('sol', 'a', 0)]));
    expect(view).toMatchObject({
      destination: 'A',
      hops: 1,
      energyCost: 2,
      duration: '1m 30s',
      arriveWith: 48,
      safety: { tone: 'success', label: '✓ Safe lanes' },
      stakes: null,
      blockedReason: null,
    });
  });

  it('warns about an unexplored lane and states what an ambush would take', () => {
    const view = buildRouteSheetView(world(), summaryOf([leg('a', 'b', 0)]));
    expect(view?.safety).toEqual({ tone: 'caution', label: '1 unexplored lane' });
    expect(view?.stakes).toBe('An ambush would take 2 × Au.');
  });

  it('is firm about a known pirated lane, and about an empty hold', () => {
    const known = world({ knownPirateEdgeIds: ['a--b'] });
    expect(buildRouteSheetView(known, summaryOf([leg('a', 'b', 0)]))?.safety).toEqual({
      tone: 'danger',
      label: '☠ 1 pirated lane',
    });
    const empty = world({ knownPirateEdgeIds: ['a--b'], cargo: {} });
    expect(buildRouteSheetView(empty, summaryOf([leg('a', 'b', 0)]))?.stakes).toBe(
      'Pirates will drain 5 EN: your hold is empty.'
    );
  });

  it('offers Begin Transit only from a star system hub', () => {
    const route = summaryOf([leg('sol', 'a', 0)]);
    expect(buildRouteSheetView(world({ gamePhase: 'STAR_SYSTEM_HUB' }), route)?.warpAvailable).toBe(
      true
    );
    expect(buildRouteSheetView(world({ gamePhase: 'ORBITING_BODY' }), route)?.warpAvailable).toBe(
      false
    );
  });

  it('blocks Begin Transit with a reason when energy is short', () => {
    const view = buildRouteSheetView(world(), summaryOf([leg('sol', 'a', 0)], false));
    expect(view).toMatchObject({ arriveWith: null, blockedReason: 'Need 8 more EN' });
  });
});
