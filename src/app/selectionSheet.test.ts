import { describe, expect, it, vi } from 'vitest';
import { GAME_CONSTANTS } from '@/engine/constants';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';
import { gameReducer } from '@/game/gameReducer';
import { scanNeighbourAndReturn } from '@/test/flyTo';
import type { CelestialBody } from '@/lib/game';
import { buildKnownMapView } from '@/lib/knownMap';
import type { MapBadges } from '@/lib/mapBadges';
import { bodySelection, systemSelection } from '@/lib/mapSelection';
import { buildSelectionSheet, type SelectionSheetContext } from './selectionSheet';

const SCAN_COST = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;

function hubState(): GameState {
  return { ...createInitialGameState('selection-sheet'), gamePhase: 'STAR_SYSTEM_HUB' };
}

const TERRA: CelestialBody = {
  id: 'terra',
  name: 'Terra',
  type: 'planet',
  parentBodyId: null,
  scanned: false,
  minableElements: [],
};
const LUNA: CelestialBody = {
  id: 'luna',
  name: 'Luna',
  type: 'moon',
  parentBodyId: 'terra',
  scanned: true,
  minableElements: [
    { symbol: 'Fe', extractionDuration: 5 },
    { symbol: 'Zz', extractionDuration: 5 },
  ],
};

function setup(state: GameState, overrides: Partial<SelectionSheetContext> = {}) {
  const view = {
    dispatch: vi.fn(),
    bodies: [TERRA, LUNA],
    onEditModeNodeTap: vi.fn(),
    onScanSystem: vi.fn(),
  };
  const ctx: SelectionSheetContext = {
    state,
    nodes: buildKnownMapView(state).nodes,
    hub: true,
    canScan: true,
    view,
    ...overrides,
  };
  return { ctx, view };
}

/** A hub run whose course is `[first, second]`: the ship, a scanned neighbour and one past it. */
function chartedTwoStops() {
  const base = hubState();
  const first = getDirectNeighborIds('sol', base.universeEdges)[0];
  const scanned = scanNeighbourAndReturn(base, first);
  const second = getDirectNeighborIds(first, base.universeEdges).find((id) => id !== 'sol') ?? '';
  const plotted = [first, second].reduce(
    (state, id) => gameReducer(state, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: id } }),
    scanned
  );
  expect(plotted.activeRoute).toEqual([first, second]);
  return { scanned, plotted, first, second };
}

describe('buildSelectionSheet: a system', () => {
  it('offers Chart course for a charted neighbour while the course is empty', () => {
    const base = hubState();
    const target = getDirectNeighborIds('sol', base.universeEdges)[0];
    const { ctx, view } = setup(base);
    const sheet = buildSelectionSheet(ctx, systemSelection(target));
    expect(sheet?.action?.label).toBe('Chart course');
    expect(sheet?.action?.ariaLabel).toBe(`Chart course to ${sheet?.title ?? ''}`);
    sheet?.action?.onPress();
    expect(view.onEditModeNodeTap).toHaveBeenCalledWith(target);
  });

  it('reads Frontier for an unscanned neighbour and lists its facts', () => {
    const base = hubState();
    const target = getDirectNeighborIds('sol', base.universeEdges)[0];
    const sheet = buildSelectionSheet(setup(base).ctx, systemSelection(target));
    expect(sheet?.chips).toContainEqual({ label: 'Frontier', tone: 'caution' });
    expect(sheet?.subtitle).toBe('Star system · Discovered');
    expect(sheet?.details.kind === 'system' && sheet.details.facts.map((f) => f.label)).toEqual([
      'Status',
      'Spaceport',
      'Bodies',
    ]);
  });

  it('offers Add stop for a star beyond the tail of a charted course', () => {
    const { scanned, first, second } = chartedTwoStops();
    const { ctx } = setup({ ...scanned, activeRoute: [first] });
    const sheet = buildSelectionSheet(ctx, systemSelection(second));
    expect(sheet?.action?.label).toBe('Add stop');
    expect(sheet?.action?.ariaLabel).toMatch(/^Add stop at /);
  });

  it('offers Remove stop for the tail and End course here for an earlier stop', () => {
    const { plotted, first, second } = chartedTwoStops();
    const { ctx } = setup(plotted);
    expect(buildSelectionSheet(ctx, systemSelection(second))?.action?.label).toBe('Remove stop');
    const earlier = buildSelectionSheet(ctx, systemSelection(first));
    expect(earlier?.action?.label).toBe('End course here');
    expect(earlier?.chips).toContainEqual({ label: 'On course', tone: 'success' });
  });

  it('offers Chart course for a star several lanes away, as a desktop click would', () => {
    const { scanned, second } = chartedTwoStops();
    const { ctx, view } = setup(scanned);
    const sheet = buildSelectionSheet(ctx, systemSelection(second));
    expect(sheet?.action?.label).toBe('Chart course');
    expect(sheet?.note).toBeUndefined();
    sheet?.action?.onPress();
    expect(view.onEditModeNodeTap).toHaveBeenCalledWith(second);
  });

  it('reads Chart course, not Add stop, when the way to a star would replace the course', () => {
    const { scanned, first } = chartedTwoStops();
    const sideways = getDirectNeighborIds('sol', scanned.universeEdges).find(
      (id) => id !== first && !getDirectNeighborIds(first, scanned.universeEdges).includes(id)
    );
    const sheet = buildSelectionSheet(
      setup({ ...scanned, activeRoute: [first] }).ctx,
      systemSelection(sideways ?? '')
    );
    expect(sheet?.action?.label).toBe('Chart course');
  });

  it('gives the planner’s reason as a note when no charted lane leads to the star', () => {
    const { scanned } = chartedTwoStops();
    const hidden = Object.keys(scanned.universeNodes).find(
      (id) =>
        !scanned.revealedNodeIds.includes(id) &&
        !getDirectNeighborIds(id, scanned.universeEdges).some((n) =>
          scanned.scannedSystemIds.includes(n)
        )
    );
    const known = { ...scanned, revealedNodeIds: [...scanned.revealedNodeIds, hidden ?? ''] };
    const sheet = buildSelectionSheet(setup(known).ctx, systemSelection(hidden ?? ''));
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toMatch(/No charted route/);
  });

  it('marks the destination as locked while the ship is underway', () => {
    const { plotted, first } = chartedTwoStops();
    const underway: GameState = {
      ...plotted,
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: first, remainingSeconds: 30, energyCost: 1 },
    };
    const sheet = buildSelectionSheet(setup(underway, { hub: false }).ctx, systemSelection(first));
    expect(sheet?.chips).toContainEqual({ label: 'Destination', tone: 'caution' });
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toMatch(/stays locked until you arrive/);
  });

  it('says You are here for the ship’s own star and charts nothing from it', () => {
    const sheet = buildSelectionSheet(setup(hubState()).ctx, systemSelection('sol'));
    expect(sheet?.chips).toEqual([{ label: 'You are here', tone: 'action' }]);
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toBeUndefined();
  });

  it('leaves Scan System to the dock at a hub and offers it elsewhere', () => {
    const state = hubState();
    expect(buildSelectionSheet(setup(state).ctx, systemSelection('sol'))?.action).toBeUndefined();
    const { ctx, view } = setup({ ...state, scannedSystemIds: [] }, { hub: false });
    const sheet = buildSelectionSheet(ctx, systemSelection('sol'));
    expect(sheet?.action?.label).toBe(`Scan System (${String(SCAN_COST)} EN)`);
    sheet?.action?.onPress();
    expect(view.onScanSystem).toHaveBeenCalledTimes(1);
  });

  it('disables Scan System without the energy, and hides it once scanned or held', () => {
    const state = { ...hubState(), scannedSystemIds: [] as string[] };
    const poor = buildSelectionSheet(
      setup({ ...state, currentEnergy: SCAN_COST - 1 }, { hub: false }).ctx,
      systemSelection('sol')
    );
    expect(poor?.action?.disabled).toBe(true);
    const scanned = { ...state, scannedSystemIds: ['sol'] };
    expect(
      buildSelectionSheet(setup(scanned, { hub: false }).ctx, systemSelection('sol'))?.action
    ).toBeUndefined();
    expect(
      buildSelectionSheet(setup(state, { hub: false, canScan: false }).ctx, systemSelection('sol'))
        ?.action
    ).toBeUndefined();
  });

  it('shows the badges a star carries in its details', () => {
    const base = hubState();
    const target = getDirectNeighborIds('sol', base.universeEdges)[0];
    const badges: MapBadges = {
      [target]: [
        { kind: 'delivery', tone: 'info', count: 1, summary: '1 delivery due', lines: ['x'] },
      ],
    };
    const sheet = buildSelectionSheet(setup(base, { badges }).ctx, systemSelection(target));
    expect(sheet?.details.kind === 'system' && sheet.details.badges).toHaveLength(1);
  });

  it('is null for a star the map does not show', () => {
    expect(buildSelectionSheet(setup(hubState()).ctx, systemSelection('nowhere'))).toBeNull();
  });

  it('offers nothing to press on a preview', () => {
    const base = hubState();
    const target = getDirectNeighborIds('sol', base.universeEdges)[0];
    const sheet = buildSelectionSheet(setup(base).ctx, systemSelection(target), { preview: true });
    expect(sheet?.title).toBeTruthy();
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toBeUndefined();
  });

  it('offers no course button on desktop, where a click charts', () => {
    const base = hubState();
    const target = getDirectNeighborIds('sol', base.universeEdges)[0];
    const sheet = buildSelectionSheet(setup(base).ctx, systemSelection(target), { desktop: true });
    expect(sheet?.action).toBeUndefined();
    expect(sheet?.note).toBeUndefined();
  });
});

describe('buildSelectionSheet: a body', () => {
  it('offers Scan while the body is unscanned, and says so', () => {
    const { ctx, view } = setup(hubState());
    const sheet = buildSelectionSheet(ctx, bodySelection('sol', 'terra'));
    expect(sheet?.title).toBe('Terra');
    expect(sheet?.subtitle).toBe('Planet');
    expect(sheet?.chips).toEqual([{ label: 'Unscanned', tone: 'neutral' }]);
    expect(sheet?.action?.label).toBe('Scan Terra');
    expect(sheet?.details).toEqual({ kind: 'body', elements: null });
    sheet?.action?.onPress();
    expect(view.dispatch).toHaveBeenCalledWith({
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: 'terra' },
    });
  });

  it('offers Go to once scanned, names the parent of a moon and lists its elements', () => {
    const { ctx, view } = setup(hubState());
    const sheet = buildSelectionSheet(ctx, bodySelection('sol', 'luna'));
    expect(sheet?.subtitle).toBe('Moon of Terra');
    expect(sheet?.chips).toEqual([]);
    expect(sheet?.action?.label).toBe('Go to Luna');
    expect(sheet?.details.kind === 'body' && sheet.details.elements?.map((e) => e.symbol)).toEqual([
      'Fe',
      'Zz',
    ]);
    expect(sheet?.details.kind === 'body' && sheet.details.elements?.[1].name).toBe('Zz');
    sheet?.action?.onPress();
    expect(view.dispatch).toHaveBeenCalledWith({
      type: 'SELECT_BODY',
      payload: { bodyId: 'luna' },
    });
  });

  it('is null for a body that is gone, and a preview drops its button', () => {
    const { ctx } = setup(hubState());
    expect(buildSelectionSheet(ctx, bodySelection('sol', 'ghost'))).toBeNull();
    expect(
      buildSelectionSheet(ctx, bodySelection('sol', 'terra'), { preview: true })?.action
    ).toBeUndefined();
  });
});
