import { useReducer, useState } from 'react';
import {
  gameReducer,
  createInitialGameState,
  type GameState,
  type GameAction,
} from '@/engine/gameStateMachine';
import {
  computeRouteSummary,
  expandSectorFrontier,
  removeRouteStopAtIndex,
  selectNodeInEditMode,
} from '@/engine/routeEngine';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import { GAME_CONSTANTS } from '@/engine/constants';
import { buildEngineNodes, buildEngineEdges } from '@/lib/starmapState';
import { getPortMarket } from '@/lib/market';
import { getElementBySymbol } from '@/lib/game';
import { TopHudBar } from '@/components/game/TopHudBar';
import { InstallScreen } from '@/components/screens/InstallScreen';
import { StarTravelScreen } from '@/components/screens/StarTravelScreen';
import { PirateScreen } from '@/components/screens/PirateScreen';
import { PirateLossScreen } from '@/components/screens/PirateLossScreen';
import { VictoryScreen } from '@/components/screens/VictoryScreen';
import { Screen } from '@/components/layout/Screen';
import { StarSystemScreen } from '@/components/screens/StarSystemScreen';
import { SpaceportWelcomeScreen } from '@/components/screens/SpaceportWelcomeScreen';
import { SpaceportMarketScreen } from '@/components/screens/SpaceportMarketScreen';
import { OrbitingScreen } from '@/components/screens/OrbitingScreen';
import { LandingScreen } from '@/components/screens/LandingScreen';
import { MiningScreen } from '@/components/screens/MiningScreen';
import type { BottomDrawerTabData } from '@/components/layout/BottomDrawer';

const SEED = 'sol-prime-001';
const ROUTE_SLOT_ID = 'slot-1';

function cargoSlots(cargo: Readonly<Record<string, number>>) {
  return Object.entries(cargo).map(([symbol, quantity]) => ({ symbol, quantity }));
}

function totalCargoUnits(cargo: Readonly<Record<string, number>>): number {
  return Object.values(cargo).reduce((sum, qty) => sum + qty, 0);
}

function resolveMapNode(currentLocationId: string, nodes: Record<string, StarNode>): StarNode {
  return (
    nodes[currentLocationId] ?? {
      id: currentLocationId,
      name: currentLocationId,
      x: 0,
      y: 0,
      isDiscovered: true,
      hasSpaceport: false,
      isFrontier: false,
      safety: 'Safe',
      bodyCount: 0,
      resourceHints: [],
    }
  );
}

type GameDispatch = (action: GameAction) => void;

interface HubView {
  dispatch: GameDispatch;
  node: StarNode;
  summary: RouteSummary;
  onContinueRoute: () => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onRemoveStopAtIndex: (legIndex: number) => void;
  onChartFrontierEdge: (frontierNodeId: string) => void;
  onSaveRouteSlot: () => void;
  onLoadRouteSlot: () => void;
}

interface TransitView {
  dispatch: GameDispatch;
  destinationHasSpaceport: boolean;
  firstLegDurationSeconds: number;
}

// ── Full-screen / dedicated views ────────────────────────────────────────────

function renderInstallGate(dispatch: GameDispatch) {
  return (
    <InstallScreen
      onDismiss={() =>
        dispatch({ type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } })
      }
    />
  );
}

function renderStarTravel(state: GameState, view: TransitView) {
  const hop = state.activeHop;
  if (!hop) return null;
  return (
    <StarTravelScreen
      fromNodeId={hop.fromNodeId}
      toNodeId={hop.toNodeId}
      legDurationSeconds={view.firstLegDurationSeconds}
      energyCost={hop.energyCost}
      remainingSeconds={hop.remainingSeconds}
      legsRemaining={Math.max(0, state.activeRoute.length - 1)}
      onTick={(seconds) =>
        view.dispatch({
          type: 'TICK_TRANSIT',
          payload: { seconds, destinationHasSpaceport: view.destinationHasSpaceport },
        })
      }
      onTimeSkip={(comboTier) => view.dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })}
      onCancelHop={() => view.dispatch({ type: 'CANCEL_HOP' })}
    />
  );
}

function renderPirateEncounter(state: GameState, dispatch: GameDispatch) {
  const hop = state.activeHop;
  if (!hop) return null;
  return (
    <PirateScreen
      remainingSeconds={hop.remainingSeconds}
      charge={0}
      threshold={10}
      comboTier={0}
      secondsPerTap={1}
      phase="active"
      onTap={() => dispatch({ type: 'EVADE_PULSE', payload: { evaded: true } })}
      onDismiss={() => dispatch({ type: 'EVADE_PULSE', payload: { evaded: false } })}
      onEvade={() => dispatch({ type: 'EVADE_PULSE', payload: { evaded: true } })}
      onFail={() => dispatch({ type: 'PIRATE_BREACH' })}
    />
  );
}

function renderPirateLoss(state: GameState, dispatch: GameDispatch) {
  const empty = totalCargoUnits(state.cargo) === 0;
  const stolen = cargoSlots(state.cargo).map((slot) => {
    const el = getElementBySymbol(slot.symbol);
    return { symbol: slot.symbol, name: el?.name ?? slot.symbol, quantity: slot.quantity };
  });
  return (
    <PirateLossScreen
      stolenCargo={stolen}
      energy={state.currentEnergy}
      maxEnergy={state.maxEnergy}
      hasEmptyHold={empty}
      onContinueTransit={() =>
        dispatch({
          type: 'ACKNOWLEDGE_PIRATE_LOSS',
          payload: { stolenCargo: {} },
        })
      }
    />
  );
}

function renderVictory(dispatch: GameDispatch) {
  return (
    <VictoryScreen
      onEndlessMode={() => dispatch({ type: 'CONTINUE_ENDLESS_MODE' })}
      onInspectCodex={() => {}}
      onNewRun={() => dispatch({ type: 'RESET_NEW_RUN' })}
    />
  );
}

// ── Composite Screen shell (TopHudBar + phase screen + 6-tab BottomDrawer) ─

function renderShell(state: GameState, children: React.ReactNode) {
  const {
    credits,
    currentEnergy,
    maxEnergy,
    currentLocationId,
    cargo,
    discoveredElementIds,
    activeRoute,
  } = state;

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <TopHudBar systemName={currentLocationId} credits={credits} energy={currentEnergy} />
      <Screen
        systemName={currentLocationId}
        credits={credits}
        energy={currentEnergy}
        maxEnergy={maxEnergy}
        showStatusBar={false}
        inTransit={false}
        drawerData={{
          currentLocationId,
          activeRoute: [...activeRoute],
          cargoHold: cargoSlots(cargo),
          discoveredCount: discoveredElementIds.length,
        }}
      >
        {children}
      </Screen>
    </div>
  );
}

function renderStarSystemHub(state: GameState, view: HubView) {
  const { dispatch, node, summary, onContinueRoute } = view;
  return (
    <StarSystemScreen
      systemName={node.name}
      systemSafety={node.safety}
      hasSpaceport={node.hasSpaceport}
      routeSummary={summary}
      onSelectBody={(body) => dispatch({ type: 'SELECT_BODY', payload: { bodyId: body.id } })}
      onOpenSpaceport={
        node.hasSpaceport
          ? () => dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
          : undefined
      }
      onContinueRoute={onContinueRoute}
    />
  );
}

function renderSpaceportWelcome(state: GameState, view: HubView) {
  const { dispatch, node, summary, onContinueRoute } = view;
  return (
    <SpaceportWelcomeScreen
      systemName={node.name}
      credits={state.credits}
      energy={state.currentEnergy}
      maxEnergy={state.maxEnergy}
      cargoCount={totalCargoUnits(state.cargo)}
      routeSummary={summary}
      onEnterMarket={() => dispatch({ type: 'ENTER_MARKET' })}
      onUndock={() => dispatch({ type: 'UNDOCK_TO_ORBIT' })}
      onContinueRoute={onContinueRoute}
    />
  );
}

function renderSpaceportMarket(state: GameState, dispatch: GameDispatch) {
  const market = getPortMarket(state.currentLocationId);
  return (
    <SpaceportMarketScreen
      credits={state.credits}
      cargoHold={cargoSlots(state.cargo)}
      market={market}
      onBuy={(symbol, quantity, price, atomicNumber) =>
        dispatch({
          type: 'EXECUTE_TRADE',
          payload: { direction: 'BUY', symbol, quantity, price, atomicNumber },
        })
      }
      onSell={(symbol, quantity, price, atomicNumber) =>
        dispatch({
          type: 'EXECUTE_TRADE',
          payload: { direction: 'SELL', symbol, quantity, price, atomicNumber },
        })
      }
      onLeaveMarket={() => dispatch({ type: 'LEAVE_MARKET' })}
    />
  );
}

function renderOrbitingBody(state: GameState, dispatch: GameDispatch) {
  const scanned = state.scannedBodyIds.includes(state.selectedBodyId ?? '');
  return (
    <OrbitingScreen
      bodyName={state.selectedBodyId ?? 'Body'}
      safety={scanned ? 'safe' : 'unsafe'}
      spectralHints={[]}
      onBackToSystem={() => dispatch({ type: 'BACK_TO_SYSTEM' })}
      onApproachLanding={() => dispatch({ type: 'APPROACH_LANDING' })}
      onScanComplete={() =>
        dispatch({
          type: 'START_OR_ADVANCE_SCAN',
          payload: { bodyId: state.selectedBodyId ?? 'sol' },
        })
      }
    />
  );
}

function renderLandingApproach(state: GameState, dispatch: GameDispatch) {
  return (
    <LandingScreen
      bodyName={state.selectedBodyId ?? 'Body'}
      safety={state.scannedBodyIds.includes(state.selectedBodyId ?? '') ? 'safe' : 'unsafe'}
      landingDuration={20}
      onBackToOrbit={() => dispatch({ type: 'ABORT_LANDING' })}
      onLand={() => dispatch({ type: 'ADVANCE_LANDING', payload: { safety: 'Safe' } })}
      onLeave={() => dispatch({ type: 'BACK_TO_SYSTEM' })}
      onUnsafeRecovery={() => dispatch({ type: 'ACCEPT_TOW_RECOVERY' })}
    />
  );
}

function renderLandedMining(state: GameState, dispatch: GameDispatch) {
  const element = state.miningElement ? getElementBySymbol(state.miningElement) : undefined;
  return (
    <MiningScreen
      credits={state.credits}
      cargoHold={cargoSlots(state.cargo)}
      energy={state.currentEnergy}
      maxEnergy={state.maxEnergy}
      selectedElement={element ?? null}
      onSelectElement={(symbol) =>
        dispatch({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } })
      }
      onAccelerateExtraction={(units) =>
        dispatch({
          type: 'ADVANCE_MINING',
          payload: {
            elementSymbol: state.miningElement ?? 'Fe',
            units,
            atomicNumber: element?.atomicNumber ?? 26,
          },
        })
      }
      onTakeOff={() => dispatch({ type: 'TAKE_OFF' })}
      onLogVictory={() => {}}
    />
  );
}

function renderShellScreen(state: GameState, view: HubView) {
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
  switch (state.gamePhase) {
    case 'STAR_SYSTEM_HUB':
      return renderShell(state, renderStarSystemHub(state, view));
    case 'SPACEPORT_WELCOME':
      return renderShell(state, renderSpaceportWelcome(state, view));
    case 'SPACEPORT_MARKET':
      return renderShell(state, renderSpaceportMarket(state, view.dispatch));
    case 'ORBITING_BODY':
      return renderShell(state, renderOrbitingBody(state, view.dispatch));
    case 'LANDING_APPROACH':
    case 'UNSAFE_RECOVERY':
      return renderShell(state, renderLandingApproach(state, view.dispatch));
    case 'LANDED_MINING':
      return renderShell(state, renderLandedMining(state, view.dispatch));
    default:
      return renderShell(state, null);
  }
}

// ── Root shell router ────────────────────────────────────────────────────────

export const App = () => {
  const [state, dispatch] = useReducer(gameReducer, SEED, createInitialGameState);
  const [mapNodes, setMapNodes] = useState<Record<string, StarNode>>(buildEngineNodes());
  const [mapEdges, setMapEdges] = useState<RouteEdge[]>(buildEngineEdges());
  const [routeError, setRouteError] = useState<string | null>(null);

  const summary = computeRouteSummary(
    mapNodes,
    mapEdges,
    state.currentLocationId,
    state.activeRoute,
    state.currentEnergy
  );
  const node = resolveMapNode(state.currentLocationId, mapNodes);
  const destinationHasSpaceport = !!(
    state.activeHop && mapNodes[state.activeHop.toNodeId]?.hasSpaceport
  );

  // ── Route / map handlers ───────────────────────────────────────────────
  // Route edits are computed with the pure route engine (selectNodeInEditMode
  // gives contiguous tail-pop / middle-sever via slice(0, index + 1)) and then
  // applied through the reducer with PLOT_ROUTE_NODE / CLEAR_ROUTE.

  const handleEditModeNodeTap = (nodeId: string) => {
    const result = selectNodeInEditMode({
      currentLocationId: state.currentLocationId,
      activeRoute: state.activeRoute,
      tappedNodeId: nodeId,
      nodes: mapNodes,
      edges: mapEdges,
    });
    setRouteError(result.error ?? null);
    if (result.error) return;
    if (result.activeRoute.length === 0) {
      dispatch({ type: 'CLEAR_ROUTE' });
      return;
    }
    const current = state.activeRoute;
    const next = result.activeRoute;
    // Plain tail append → a single append action.
    if (
      next.length === current.length + 1 &&
      next[next.length - 1] === nodeId &&
      current.every((id, i) => next[i] === id)
    ) {
      dispatch({ type: 'PLOT_ROUTE_NODE', payload: { nodeId } });
      return;
    }
    // Tail pop or middle sever → rebuild the canonical stop list.
    dispatch({ type: 'CLEAR_ROUTE' });
    for (const id of next) dispatch({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: id } });
  };

  const handleRemoveStopAtIndex = (legIndex: number) => {
    const chain = [state.currentLocationId, ...state.activeRoute];
    const kept = removeRouteStopAtIndex(chain, legIndex);
    const next = kept.slice(1);
    if (next.length === 0) {
      dispatch({ type: 'CLEAR_ROUTE' });
      return;
    }
    const current = state.activeRoute;
    if (next.length === current.length && next.every((id, i) => id === current[i])) return;
    dispatch({ type: 'CLEAR_ROUTE' });
    for (const id of next) dispatch({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: id } });
  };

  const handleEngageWarp = () => {
    const firstLeg = summary.legs[0];
    if (!firstLeg || !summary.canAfford) return;
    dispatch({
      type: 'ENGAGE_WARP',
      payload: {
        firstLegEnergyCost: firstLeg.energyCost,
        firstLegSeconds: firstLeg.durationSeconds,
      },
    });
  };

  const handleChartFrontierEdge = (frontierNodeId: string) => {
    // The engine owns the affordability guard; only expand the client-side
    // graph when the charge actually went through.
    const preview = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId },
    });
    if (preview.currentEnergy === state.currentEnergy) return;
    dispatch({ type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId } });
    const expansion = expandSectorFrontier(frontierNodeId, mapNodes, mapEdges);
    setMapNodes(expansion.nodes);
    setMapEdges([...expansion.edges]);
  };

  const handleSaveRouteSlot = () =>
    dispatch({ type: 'SAVE_ROUTE_SLOT', payload: { slotId: ROUTE_SLOT_ID } });
  const handleLoadRouteSlot = () =>
    dispatch({ type: 'LOAD_ROUTE_SLOT', payload: { slotId: ROUTE_SLOT_ID } });

  const view: HubView = {
    dispatch,
    node,
    summary,
    onContinueRoute: handleEngageWarp,
    onEditModeNodeTap: handleEditModeNodeTap,
    onRemoveStopAtIndex: handleRemoveStopAtIndex,
    onChartFrontierEdge: handleChartFrontierEdge,
    onSaveRouteSlot: handleSaveRouteSlot,
    onLoadRouteSlot: handleLoadRouteSlot,
  };

  const drawerData: BottomDrawerTabData = {
    nodes: mapNodes,
    edges: mapEdges,
    currentLocationId: state.currentLocationId,
    activeRoute: [...state.activeRoute],
    currentEnergy: state.currentEnergy,
    maxEnergy: state.maxEnergy,
    cargoHold: cargoSlots(state.cargo),
    discoveredCount: state.discoveredElementIds.length,
    summary,
    routeError,
    onEditModeNodeTap: handleEditModeNodeTap,
    onClearRoute: () => dispatch({ type: 'CLEAR_ROUTE' }),
    onRemoveStopAtIndex: handleRemoveStopAtIndex,
    onEngageWarp: handleEngageWarp,
    onChartFrontierEdge: handleChartFrontierEdge,
    onSaveRouteSlot: handleSaveRouteSlot,
    onLoadRouteSlot: handleLoadRouteSlot,
  };

  const transitView: TransitView = {
    dispatch,
    destinationHasSpaceport,
    firstLegDurationSeconds: summary.legs[0]?.durationSeconds ?? 0,
  };

  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
  switch (state.gamePhase) {
    case 'INSTALL_GATE':
      return renderInstallGate(dispatch);
    case 'IN_TRANSIT':
      return renderStarTravel(state, transitView);
    case 'PIRATE_ENCOUNTER':
      return renderPirateEncounter(state, dispatch);
    case 'PIRATE_LOSS':
      return renderPirateLoss(state, dispatch);
    case 'CODEX_VICTORY':
      return renderVictory(dispatch);
    default:
      return renderShellScreen(state, view);
  }
};

export default App;
