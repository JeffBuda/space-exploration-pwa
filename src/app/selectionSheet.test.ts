import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';
import { gameReducer } from '@/game/gameReducer';
import type { CelestialBody } from '@/lib/game';
import { buildKnownMapView } from '@/lib/knownMap';
import type { MapBadges } from '@/lib/mapBadges';
import type { MapSelection } from '@/lib/mapSelection';
import { buildSelectionSheet, type SelectionSheetInput } from './selectionSheet';

const TERRA: CelestialBody = {
  id: 'terra',
  name: 'Terra',
  type: 'planet',
  scanned: false,
  minableElements: [],
};
const LUNA: CelestialBody = {
  id: 'luna',
  name: 'Luna',
  type: 'moon',
  parentBodyId: 'terra',
  scanned: true,
  minableElements: [{ symbol: 'Fe', extractionDuration: 1 }],
};

const start = (over: Partial<GameState> = {}): GameState => ({
  ...createInitialGameState('selection-sheet-seed'),
  gamePhase: 'STAR_SYSTEM_HUB',
  scannedBodyIds: ['luna'],
  ...over,
});

function setup(state: GameState, over: Partial<SelectionSheetInput> = {}) {
  const view = {
    dispatch: vi.fn(),
    bodies: [TERRA, LUNA],
    onEditModeNodeTap: vi.fn(),
    onScanSystem: vi.fn(),
    isCurrentSystemScanned: false,
  };
  const input: SelectionSheetInput = {
    state,
    view,
    nodes: buildKnownMapView(state).nodes,
    badges: {},
    hub: false,
    canScan: true,
    card: false,
    ...over,
  };
  const build = (selection: MapSelection, preview = false) =>
    buildSelectionSheet(input, selection, { preview });
  return { view, build, state };
}

const star = (systemId: string): MapSelection => ({ kind: 'system', systemId });
const body = (bodyId: string): MapSelection => ({ kind: 'body', systemId: 'sol', bodyId });
const firstNeighbor = (state: GameState) => getDirectNeighborIds('sol', state.universeEdges)[0];

describe('buildSelectionSheet: a star', () => {
  it('offers Chart course when the course is empty, and presses the tap handler', () => {
    const state = start();
    const target = firstNeighbor(state);
    const { build, view } = setup(state);
    const sheet = build(star(target));
    expect(sheet?.action).toMatchObject({ label: 'Chart course', icon: 'route' });
    expect(sheet?.action?.ariaLabel).toMatch(/^Chart course to /);
    sheet?.action?.onPress();
    expect(view.onEditModeNodeTap).toHaveBeenCalledWith(target);
  });

  it('words each course tap: add, remove the tail, end at an earlier stop', () => {
    const base = start();
    const first = firstNeighbor(base);
    const second = getDirectNeighborIds(first, base.universeEdges).find((id) => id !== 'sol');
    const charted = [
      { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: first } },
      { type: 'TAP_ROUTE_NODE', payload: { nodeId: first } },
      { type: 'TAP_ROUTE_NODE', payload: { nodeId: second ?? '' } },
    ] as const;
    const state = charted.reduce(gameReducer, base);
    expect(state.activeRoute).toEqual([first, second]);
    const { build } = setup(state);
    expect(build(star(second ?? ''))?.action?.label).toBe('Remove stop');
    expect(build(star(first))?.action?.label).toBe('End course here');
    expect(build(star(first))?.badges).toContainEqual({ label: 'On course', tone: 'neutral' });
  });

  it('offers Add stop for a star next to the course tail', () => {
    const base = start();
    const first = firstNeighbor(base);
    const charted = gameReducer(base, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: first },
    });
    const state = gameReducer(charted, { type: 'TAP_ROUTE_NODE', payload: { nodeId: first } });
    const next = getDirectNeighborIds(first, state.universeEdges).find((id) => id !== 'sol');
    const { build } = setup(state);
    expect(build(star(next ?? ''))?.action?.label).toBe('Add stop');
  });

  it('says why a star out of reach has no action', () => {
    const base = start();
    const first = firstNeighbor(base);
    const state = gameReducer(base, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: first },
    });
    const far = getDirectNeighborIds(first, state.universeEdges).find(
      (id) => id !== 'sol' && !base.revealedNodeIds.includes(id)
    );
    const { build } = setup(state);
    const sheet = build(star(far ?? ''));
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toMatch(/No direct charted hyperlane from/);
  });

  it('marks the destination in flight and keeps it locked', () => {
    const base = start();
    const target = firstNeighbor(base);
    const state = start({
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: target, remainingSeconds: 5, energyCost: 1 },
    });
    const sheet = setup(state).build(star(target));
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toMatch(/stays locked until you arrive/);
    expect(sheet?.badges).toContainEqual({ label: 'Destination', tone: 'neutral' });
  });

  it('marks a frontier star and tells what is known about it', () => {
    const state = start();
    const target = firstNeighbor(state);
    const sheet = setup(state).build(star(target));
    expect(sheet?.badges).toContainEqual({ label: 'Frontier', tone: 'caution' });
    expect(sheet?.subtitle).toBe('Star system · Discovered');
    expect(sheet?.details).toMatchObject({
      kind: 'system',
      facts: [
        { label: 'Status', value: 'Discovered' },
        { label: 'Spaceport', value: expect.any(String) as string },
        { label: 'Bodies', value: expect.any(String) as string },
      ],
    });
  });

  it('carries the badge lines of the star into its details', () => {
    const state = start();
    const target = firstNeighbor(state);
    const badges: MapBadges = {
      [target]: [
        {
          kind: 'delivery',
          tone: 'info',
          count: 1,
          summary: '1 delivery due',
          lines: ['Deliver x'],
        },
      ],
    };
    const sheet = setup(state, { badges }).build(star(target));
    expect(sheet?.details).toMatchObject({ kind: 'system', badges: badges[target] });
  });

  it('is null for a star the known map does not hold', () => {
    expect(setup(start()).build(star('nowhere'))).toBeNull();
  });

  it('is read-only as a hover preview', () => {
    const state = start();
    const sheet = setup(state).build(star(firstNeighbor(state)), true);
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toBeUndefined();
  });
});

describe('buildSelectionSheet: the ship’s own system', () => {
  it('says "You are here" and offers Scan System outside a hub while unscanned', () => {
    const { build, view } = setup(start());
    const sheet = build(star('sol'));
    expect(sheet?.badges).toContainEqual({ label: 'You are here', tone: 'action' });
    expect(sheet?.action).toMatchObject({ label: 'Scan System (5 EN)', icon: 'scan' });
    sheet?.action?.onPress();
    expect(view.onScanSystem).toHaveBeenCalledOnce();
  });

  it('disables Scan System without the energy for it', () => {
    const sheet = setup(start({ currentEnergy: 1 })).build(star('sol'));
    expect(sheet?.action?.disabled).toBe(true);
  });

  it('never offers Scan System at a hub, where the dock owns it', () => {
    expect(setup(start(), { hub: true }).build(star('sol'))?.action).toBeUndefined();
  });

  it('offers nothing once the system is scanned', () => {
    const { build, view } = setup(start());
    view.isCurrentSystemScanned = true;
    expect(build(star('sol'))?.action).toBeUndefined();
  });

  it('offers nothing while the ship is underway', () => {
    expect(setup(start(), { canScan: false }).build(star('sol'))?.action).toBeUndefined();
  });

  it('does not offer to clear the course by tapping the ship’s own star', () => {
    const base = start();
    const first = firstNeighbor(base);
    const state = gameReducer(
      gameReducer(base, { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: first } }),
      {
        type: 'TAP_ROUTE_NODE',
        payload: { nodeId: first },
      }
    );
    const sheet = setup(state, { hub: true }).build(star('sol'));
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toBeUndefined();
  });

  it('on the desktop card offers only Scan System, never a course action', () => {
    const state = start();
    const { build } = setup(state, { card: true });
    expect(build(star('sol'))?.action?.label).toBe('Scan System (5 EN)');
    expect(build(star(firstNeighbor(state)))?.action).toBeUndefined();
    expect(build(star(firstNeighbor(state)))?.note).toBeUndefined();
  });
});

describe('buildSelectionSheet: a body', () => {
  it('offers Scan while unscanned and starts the scan', () => {
    const { build, view } = setup(start());
    const sheet = build(body('terra'));
    expect(sheet?.title).toBe('Terra');
    expect(sheet?.subtitle).toBe('Planet');
    expect(sheet?.badges).toEqual([{ label: 'Unscanned', tone: 'neutral' }]);
    expect(sheet?.action).toMatchObject({ label: 'Scan Terra', icon: 'scan' });
    expect(sheet?.details).toEqual({ kind: 'body', scanned: false, elements: [] });
    sheet?.action?.onPress();
    expect(view.dispatch).toHaveBeenCalledWith({
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: 'terra' },
    });
  });

  it('offers Go to once scanned, names the parent of a moon and lists its elements', () => {
    const { build, view } = setup(start());
    const sheet = build(body('luna'));
    expect(sheet?.subtitle).toBe('Moon of Terra');
    expect(sheet?.badges).toEqual([]);
    expect(sheet?.action).toMatchObject({ label: 'Go to Luna', icon: 'goto' });
    expect(sheet?.details).toEqual({
      kind: 'body',
      scanned: true,
      elements: [{ symbol: 'Fe', name: 'Iron' }],
    });
    sheet?.action?.onPress();
    expect(view.dispatch).toHaveBeenCalledWith({
      type: 'SELECT_BODY',
      payload: { bodyId: 'luna' },
    });
  });

  it('is null for a body the system does not hold, and read-only as a preview', () => {
    const { build } = setup(start());
    expect(build(body('ghost'))).toBeNull();
    expect(build(body('terra'), true)?.action).toBeUndefined();
  });
});
