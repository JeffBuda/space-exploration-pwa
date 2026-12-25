import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useRouteHandlers } from './useRouteHandlers';
import type { GameState, ActiveHop } from '@/engine/gameStateMachine.types';
import type { StarNode, RouteSummary } from '@/engine/mapTypes';

import { INITIAL_MILESTONE_COUNTERS } from '@/engine/milestoneTracker';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { INITIAL_DEBUG } from '@/engine/gameStateMachine.minigameDebug';
import { INITIAL_FINANCIALS } from '@/engine/financials';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';

// Mock the dependencies
vi.mock('@/lib/knownMap', () => ({
  planEditModeTap: vi.fn(),
}));

vi.mock('@/engine/routeEngine', () => ({
  buildAnchoredChain: vi.fn(),
  removeRouteStopAtIndex: vi.fn(),
  routeAnchorId: (state: { currentLocationId: string }) => state.currentLocationId,
}));

import { planEditModeTap } from '@/lib/knownMap';
import { buildAnchoredChain, removeRouteStopAtIndex } from '@/engine/routeEngine';

const createMockState = (_overrides: Partial<GameState> = {}): GameState => ({
  originalSeed: 'test-seed',
  universeNodes: {},
  universeEdges: [],
  universeBodies: {},
  portMarkets: {},
  revealedNodeIds: ['sol', 'alpha'],
  scannedSystemIds: ['sol'],
  probeChartedEdgeIds: [],
  knownPirateEdgeIds: [],
  knownClearEdgeIds: [],
  probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 },
  activeProbes: [],
  nextNpcSeqId: 1,
  latestRetiredProbeNotice: null,
  gamePhase: 'STAR_SYSTEM_HUB',
  credits: 1000,
  currentEnergy: 100,
  maxEnergy: 100,
  cargo: {},
  discoveredElementIds: [],
  endlessMode: false,
  currentLocationId: 'sol',
  lastSpaceportSystemId: 'sol',
  activeRoute: ['alpha', 'beta'],
  activeHop: { fromNodeId: 'sol', toNodeId: 'alpha', energyCost: 10 } as ActiveHop,
  selectedBodyId: null,
  scannedBodyIds: [],
  miningElement: null,
  ambushTriggeredThisLeg: false,
  routeSlots: {},
  systemMenuOpen: false,
  debugConsoleOpen: false,
  activeContracts: [],
  recentExpiredContracts: [],
  elapsedSeconds: 0,
  ...INITIAL_FINANCIALS,
  minigames: INITIAL_MINIGAMES,
  debug: INITIAL_DEBUG,
  miningProgressSeconds: 0,
  colonies: [],
  colonyEstablishment: null,
  hackBots: [],
  notesDocs: [],
  pybot: INITIAL_PYBOT_SLICE,
  tutorial: { enabled: true, dismissedScreenIds: [] },
  milestones: INITIAL_MILESTONE_COUNTERS,
  unlockedAchievementIds: [],
});

const createMockSummary = (_overrides: Partial<RouteSummary> = {}): RouteSummary => ({
  legs: [
    {
      fromNodeId: 'sol',
      toNodeId: 'alpha',
      energyCost: 10,
      durationSeconds: 30,
      distanceLY: 5,
      legIndex: 0,
      toNodeName: 'Alpha',
    },
    {
      fromNodeId: 'alpha',
      toNodeId: 'beta',
      energyCost: 15,
      durationSeconds: 45,
      distanceLY: 8,
      legIndex: 1,
      toNodeName: 'Beta',
    },
  ],
  totalDistanceLY: 13,
  totalEnergyCost: 25,
  totalDurationSeconds: 75,
  canAfford: true,
  energyShortfall: 0,
  ..._overrides,
});

const createMockMapNodes = (): Record<string, StarNode> => ({
  sol: {
    id: 'sol',
    name: 'Sol',
    x: 0,
    y: 0,
    isDiscovered: true,
    hasSpaceport: true,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 0,
    resourceHints: [],
  },
  alpha: {
    id: 'alpha',
    name: 'Alpha',
    x: 100,
    y: 100,
    isDiscovered: true,
    hasSpaceport: false,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 0,
    resourceHints: [],
  },
  beta: {
    id: 'beta',
    name: 'Beta',
    x: 200,
    y: 200,
    isDiscovered: true,
    hasSpaceport: true,
    isFrontier: true,
    safety: 'Unsafe',
    bodyCount: 0,
    resourceHints: [],
  },
});

describe('useRouteHandlers', () => {
  it('returns all handler functions and derived values', () => {
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: vi.fn(),
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary(),
      })
    );

    expect(typeof result.current.handleEditModeNodeTap).toBe('function');
    expect(typeof result.current.handleRemoveStopAtIndex).toBe('function');
    expect(typeof result.current.handleEngageWarp).toBe('function');
    expect(typeof result.current.handleScanSystem).toBe('function');
    expect(typeof result.current.handleClearRoute).toBe('function');
    expect(typeof result.current.destinationHasSpaceport).toBe('boolean');
    expect(result.current.node).toBeDefined();
  });

  it('handleEditModeNodeTap calls planEditModeTap and dispatches actions', () => {
    (planEditModeTap as ReturnType<typeof vi.fn>).mockReturnValue({
      error: null,
      actions: [{ type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'alpha' } }],
    });

    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: createMockSummary(),
      })
    );

    act(() => {
      result.current.handleEditModeNodeTap('alpha');
    });

    expect(planEditModeTap).toHaveBeenCalledWith(expect.any(Object), 'alpha', { autoRoute: false });
    expect(mockSetRouteError).toHaveBeenCalledWith(null);
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('handleEditModeNodeTap sets route error when plan has error', () => {
    (planEditModeTap as ReturnType<typeof vi.fn>).mockReturnValue({
      error: 'Invalid route',
      actions: [],
    });

    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: createMockSummary(),
      })
    );

    act(() => {
      result.current.handleEditModeNodeTap('invalid');
    });

    expect(mockSetRouteError).toHaveBeenCalledWith('Invalid route');
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('handleRemoveStopAtIndex clears route when no stops remain', () => {
    (buildAnchoredChain as ReturnType<typeof vi.fn>).mockReturnValue(['sol', 'alpha']);
    (removeRouteStopAtIndex as ReturnType<typeof vi.fn>).mockReturnValue(['sol']);

    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: createMockSummary(),
      })
    );

    act(() => {
      result.current.handleRemoveStopAtIndex(0);
    });

    expect(buildAnchoredChain).toHaveBeenCalledWith('sol', ['alpha', 'beta']);
    expect(removeRouteStopAtIndex).toHaveBeenCalledWith(['sol', 'alpha'], 0);
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('handleRemoveStopAtIndex updates route when stops remain', () => {
    (buildAnchoredChain as ReturnType<typeof vi.fn>).mockReturnValue([
      'sol',
      'alpha',
      'beta',
      'gamma',
    ]);
    (removeRouteStopAtIndex as ReturnType<typeof vi.fn>).mockReturnValue(['sol', 'beta', 'gamma']);

    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: { ...createMockState(), activeRoute: ['alpha', 'beta', 'gamma'] },
        dispatch: mockDispatch,
        mapNodes: {
          ...createMockMapNodes(),
          gamma: {
            id: 'gamma',
            name: 'Gamma',
            x: 300,
            y: 300,
            isDiscovered: true,
            hasSpaceport: false,
            isFrontier: true,
            safety: 'Unsafe',
            bodyCount: 0,
            resourceHints: [],
          },
        },
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: createMockSummary({
          legs: [
            {
              fromNodeId: 'sol',
              toNodeId: 'alpha',
              energyCost: 10,
              durationSeconds: 30,
              distanceLY: 5,
              legIndex: 0,
              toNodeName: 'Alpha',
            },
            {
              fromNodeId: 'alpha',
              toNodeId: 'beta',
              energyCost: 15,
              durationSeconds: 45,
              distanceLY: 8,
              legIndex: 1,
              toNodeName: 'Beta',
            },
            {
              fromNodeId: 'beta',
              toNodeId: 'gamma',
              energyCost: 20,
              durationSeconds: 60,
              distanceLY: 10,
              legIndex: 2,
              toNodeName: 'Gamma',
            },
          ],
        }),
      })
    );

    act(() => {
      result.current.handleRemoveStopAtIndex(0);
    });

    expect(mockDispatch).toHaveBeenCalledTimes(3);
  });

  it('handleEngageWarp dispatches ENGAGE_WARP when affordable', () => {
    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: createMockSummary({ canAfford: true }),
      })
    );

    act(() => {
      result.current.handleEngageWarp();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('handleEngageWarp leaves orbit first, then engages warp', () => {
    const mockDispatch = vi.fn();
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: { ...createMockState(), gamePhase: 'ORBITING_BODY' },
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary({ canAfford: true }),
      })
    );
    act(() => {
      result.current.handleEngageWarp();
    });
    expect(mockDispatch.mock.calls.map(([action]) => (action as { type: string }).type)).toEqual([
      'BACK_TO_SYSTEM',
      'ENGAGE_WARP',
    ]);
  });

  it('handleEngageWarp does nothing from a phase the ship cannot leave on its own', () => {
    const mockDispatch = vi.fn();
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: { ...createMockState(), gamePhase: 'PIRATE_LOSS' },
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary({ canAfford: true }),
      })
    );
    act(() => {
      result.current.handleEngageWarp();
    });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('handleEditModeNodeTap asks the planner to auto-route when enabled', () => {
    (planEditModeTap as ReturnType<typeof vi.fn>).mockReturnValue({ error: null, actions: [] });
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: vi.fn(),
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary(),
        autoRoute: true,
      })
    );
    act(() => {
      result.current.handleEditModeNodeTap('beta');
    });
    expect(planEditModeTap).toHaveBeenLastCalledWith(expect.any(Object), 'beta', {
      autoRoute: true,
    });
  });

  it('handleEngageWarp does nothing when not affordable', () => {
    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: createMockSummary({ canAfford: false }),
      })
    );

    act(() => {
      result.current.handleEngageWarp();
    });

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('handleEngageWarp does nothing when no legs', () => {
    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: {
          legs: [],
          totalDistanceLY: 0,
          totalEnergyCost: 0,
          totalDurationSeconds: 0,
          canAfford: true,
          energyShortfall: 0,
        },
      })
    );

    act(() => {
      result.current.handleEngageWarp();
    });

    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('handleScanSystem dispatches SCAN_CURRENT_SYSTEM', () => {
    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: createMockSummary(),
      })
    );

    act(() => {
      result.current.handleScanSystem();
    });

    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('handleClearRoute clears error and dispatches CLEAR_ROUTE', () => {
    const mockDispatch = vi.fn();
    const mockSetRouteError = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: mockSetRouteError,
        summary: createMockSummary(),
      })
    );

    act(() => {
      result.current.handleClearRoute();
    });

    expect(mockSetRouteError).toHaveBeenCalledWith(null);
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('handleSaveCourse dispatches SAVE_ROUTE_SLOT for the saved course', () => {
    const mockDispatch = vi.fn();

    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: mockDispatch,
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary(),
      })
    );

    act(() => {
      result.current.handleSaveCourse();
    });

    expect(mockDispatch).toHaveBeenCalledWith({ type: 'SAVE_ROUTE_SLOT' });
  });

  it('destinationHasSpaceport is true when active hop destination has spaceport', () => {
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: {
          ...createMockState(),
          activeHop: { fromNodeId: 'sol', toNodeId: 'beta', energyCost: 10 } as ActiveHop,
        },
        dispatch: vi.fn(),
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary(),
      })
    );

    expect(result.current.destinationHasSpaceport).toBe(true);
  });

  it('destinationHasSpaceport is false when active hop destination has no spaceport', () => {
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: {
          ...createMockState(),
          activeHop: { fromNodeId: 'sol', toNodeId: 'alpha', energyCost: 10 } as ActiveHop,
        },
        dispatch: vi.fn(),
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary(),
      })
    );

    expect(result.current.destinationHasSpaceport).toBe(false);
  });

  it('destinationHasSpaceport is false when no active hop', () => {
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: { ...createMockState(), activeHop: null },
        dispatch: vi.fn(),
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary(),
      })
    );

    expect(result.current.destinationHasSpaceport).toBe(false);
  });

  it('node returns mapped node for current location', () => {
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: createMockState(),
        dispatch: vi.fn(),
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary(),
      })
    );

    expect(result.current.node.id).toBe('sol');
    expect(result.current.node.name).toBe('Sol');
    expect(result.current.node.hasSpaceport).toBe(true);
  });

  it('node returns fallback when current location not in map', () => {
    const { result } = renderHook(() =>
      useRouteHandlers({
        state: { ...createMockState(), currentLocationId: 'unknown' },
        dispatch: vi.fn(),
        mapNodes: createMockMapNodes(),
        _mapEdges: [],
        setRouteError: vi.fn(),
        summary: createMockSummary(),
      })
    );

    expect(result.current.node.id).toBe('unknown');
    expect(result.current.node.name).toBe('unknown');
    expect(result.current.node.hasSpaceport).toBe(false);
    expect(result.current.node.safety).toBe('Safe');
  });
});
