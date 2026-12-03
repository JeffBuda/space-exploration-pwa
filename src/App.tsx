import { useMemo, useState, type ReactNode } from 'react';
import { getVisibleDrawerTabs } from '@/lib/featureFlags';
import {
  gameReducer,
  type GameState,
  type GameAction,
  type GamePhase,
} from '@/engine/gameStateMachine';
import { formatElapsedDuration, type OfflineResolution } from '@/engine/offlineProgression';
import {
  computeRouteSummary,
  expandSectorFrontier,
  removeRouteStopAtIndex,
  selectNodeInEditMode,
} from '@/engine/routeEngine';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import { buildEngineNodes, buildEngineEdges } from '@/lib/starmapState';
import { getPortMarket } from '@/lib/market';
import { getElementBySymbol, SOL_BODIES, type CelestialBody } from '@/lib/game';
import type { PeriodicElement } from '@/lib/elements';
import { TopHudBar } from '@/components/game/TopHudBar';
import { InstallScreen } from '@/components/screens/InstallScreen';
import { StarTravelScreen } from '@/components/screens/StarTravelScreen';
import { PirateScreen } from '@/components/screens/PirateScreen';
import { PirateLossScreen } from '@/components/screens/PirateLossScreen';
import { VictoryScreen } from '@/components/screens/VictoryScreen';
import { WelcomeBackModal } from '@/components/screens/WelcomeBackModal';
import { Screen } from '@/components/layout/Screen';
import {
  StarSystemScreenBody as StarSystemScreen,
  StarSystemScreenActionDock,
} from '@/components/screens/StarSystemScreen';
import {
  SpaceportWelcomeScreenBody as SpaceportWelcomeScreen,
  SpaceportWelcomeScreenActionDock,
} from '@/components/screens/SpaceportWelcomeScreen';
import {
  SpaceportMarketScreen,
  SpaceportMarketScreenActionDock,
} from '@/components/screens/SpaceportMarketScreen';
import { OrbitingScreen, OrbitingScreenActionDock } from '@/components/screens/OrbitingScreen';
import { LandingScreen, LandingScreenActionDock } from '@/components/screens/LandingScreen';
import { MiningScreen, MiningScreenActionDock } from '@/components/screens/MiningScreen';
import { UnsafeRecoveryModal } from '@/components/screens/UnsafeRecoveryModal';
import { usePersistentGame } from '@/hooks/usePersistentGame';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';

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

/** Lookup of the starter system's celestial bodies by id (minables populated post-scan). */
function buildBodyMap(): Record<string, CelestialBody> {
  const map: Record<string, CelestialBody> = {};
  for (const body of SOL_BODIES) {
    map[body.id] = body;
  }
  return map;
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

function renderInstallGate(dispatch: GameDispatch, showWipFeatures: boolean) {
  return (
    <InstallScreen
      onDismiss={() =>
        dispatch({ type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } })
      }
      showWipFeatures={showWipFeatures}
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

/** Ambush countdown duration in seconds (defensive: Sol-origin hops never ambush). */
const AMBUSH_COUNTDOWN_SECONDS = 30;

function renderPirateEncounter(dispatch: GameDispatch) {
  return (
    <PirateScreen
      remainingSeconds={AMBUSH_COUNTDOWN_SECONDS}
      onEvade={() => dispatch({ type: 'EVADE_PULSE', payload: { evaded: true } })}
      onFail={() => dispatch({ type: 'PIRATE_BREACH' })}
      onDismiss={() => dispatch({ type: 'PIRATE_BREACH' })}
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
      onNewRun={() => dispatch({ type: 'RESET_NEW_RUN' })}
    />
  );
}

// ── Composite Screen shell (TopHudBar + phase screen + 6-tab BottomDrawer) ─

function renderStarSystemHub(state: GameState, view: HubView) {
  const { dispatch, node } = view;
  return (
    <StarSystemScreen
      systemName={node.name}
      systemSafety={node.safety}
      onSelectBody={(body) => dispatch({ type: 'SELECT_BODY', payload: { bodyId: body.id } })}
    />
  );
}

/** Map the active GamePhase to a read-only screen title for the top HUD bar. */
function screenTitleForPhase(gamePhase: GamePhase): string {
  switch (gamePhase) {
    case 'INSTALL_GATE':
      return 'Install';
    case 'STAR_SYSTEM_HUB':
      return 'Star System';
    case 'SPACEPORT_WELCOME':
      return 'Spaceport';
    case 'SPACEPORT_MARKET':
      return 'Market';
    case 'IN_TRANSIT':
      return 'Star Travel';
    case 'ORBITING_BODY':
      return 'Orbiting';
    case 'LANDING_APPROACH':
      return 'Landing';
    case 'LANDED_MINING':
      return 'Mining';
    case 'PIRATE_ENCOUNTER':
      return 'Pirate Ambush';
    case 'PIRATE_LOSS':
      return 'Breach Report';
    case 'UNSAFE_RECOVERY':
      return 'Unsafe Recovery';
    case 'CODEX_VICTORY':
      return 'Codex Victory';
    default:
      return '';
  }
}

function renderSpaceportWelcome(state: GameState, view: HubView) {
  const { node } = view;
  return (
    <SpaceportWelcomeScreen
      systemName={node.name}
      credits={state.credits}
      energy={state.currentEnergy}
      maxEnergy={state.maxEnergy}
      cargoCount={totalCargoUnits(state.cargo)}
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
    />
  );
}

function renderOrbitingBody(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>
) {
  const bodyId = state.selectedBodyId ?? '';
  const body = bodyById[bodyId];
  const scanned = state.scannedBodyIds.includes(bodyId);
  return (
    <OrbitingScreen
      bodyName={body?.name ?? bodyId ?? 'Body'}
      isScanned={scanned}
      safety={scanned ? (body?.safety ?? 'safe') : undefined}
      spectralHints={body?.preScanHints ?? []}
      minableElements={
        scanned
          ? (body?.minableElements ?? [])
              .map((minable) => getElementBySymbol(minable.symbol))
              .filter((element): element is PeriodicElement => element !== undefined)
          : []
      }
      onScanComplete={() => dispatch({ type: 'START_OR_ADVANCE_SCAN', payload: { bodyId } })}
      onApproachLanding={() => dispatch({ type: 'APPROACH_LANDING' })}
      onBackToSystem={() => dispatch({ type: 'BACK_TO_SYSTEM' })}
    />
  );
}

function renderLandingApproach(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>,
  descentComplete = false
): ReactNode {
  const bodyId = state.selectedBodyId ?? '';
  const body = bodyById[bodyId];
  const safety = body?.safety ?? 'safe';
  const safetyAction = body?.safety === 'safe' ? 'Safe' : 'Unsafe';
  return (
    <>
      <LandingScreen
        bodyName={body?.name ?? bodyId ?? 'Body'}
        safety={safety}
        landingDurationSeconds={body?.landingDuration ?? 20}
        descentComplete={descentComplete}
        onBackToOrbit={() => dispatch({ type: 'ABORT_LANDING' })}
        onLand={() => dispatch({ type: 'ADVANCE_LANDING', payload: { safety: safetyAction } })}
        onLeave={() => dispatch({ type: 'BACK_TO_SYSTEM' })}
      />
      {state.gamePhase === 'UNSAFE_RECOVERY' && (
        <UnsafeRecoveryModal open onAccept={() => dispatch({ type: 'ACCEPT_TOW_RECOVERY' })} />
      )}
    </>
  );
}

function renderLandedMining(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>
) {
  const element = state.miningElement ? getElementBySymbol(state.miningElement) : undefined;
  const body = state.selectedBodyId ? bodyById[state.selectedBodyId] : undefined;
  const elements = (body?.minableElements ?? [])
    .map((minable) => getElementBySymbol(minable.symbol))
    .filter((element): element is PeriodicElement => element !== undefined);
  return (
    <MiningScreen
      bodyName={body?.name ?? state.selectedBodyId ?? 'Surface'}
      elements={elements}
      selectedElement={element ?? null}
      cargo={state.cargo}
      credits={state.credits}
      onSelectElement={(symbol) =>
        dispatch({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } })
      }
      onCycleComplete={({ elementSymbol, atomicNumber }) =>
        dispatch({
          type: 'ADVANCE_MINING',
          payload: { elementSymbol, units: 1, atomicNumber },
        })
      }
      onTakeOff={() => dispatch({ type: 'TAKE_OFF' })}
    />
  );
}

function renderShell(
  state: GameState,
  children: React.ReactNode,
  gameTabCallbacks: GameTabProps,
  view: HubView,
  mapNodes: Record<string, StarNode>,
  mapEdges: RouteEdge[],
  showWipFeatures: boolean,
  onToggleShowWipFeatures: () => void,
  actionDock?: React.ReactNode
): React.ReactNode {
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
      <TopHudBar
        systemName={currentLocationId}
        screenTitle={screenTitleForPhase(state.gamePhase)}
        credits={credits}
        energy={currentEnergy}
        regenLabel={state.gamePhase === 'LANDED_MINING' ? '0 EN/m (Mining)' : '+1.0 EN/m'}
      />
      <Screen
        systemName={currentLocationId}
        credits={credits}
        energy={currentEnergy}
        maxEnergy={maxEnergy}
        showStatusBar={false}
        inTransit={false}
        regenLabel={state.gamePhase === 'LANDED_MINING' ? '0 EN/m (Mining)' : '+1.0 EN/m'}
        tabs={getVisibleDrawerTabs(showWipFeatures)}
        // TopHudBar above is position: fixed (~54 px). Push Screen content down so the
        // BottomDrawer (and its close/minimize handle) never renders under the status bar.
        className="pt-14"
        actionDock={actionDock}
        drawerData={{
          currentLocationId,
          activeRoute: [...activeRoute],
          cargoHold: cargoSlots(cargo),
          discoveredElementIds,
          game: gameTabCallbacks,
          nodes: mapNodes,
          edges: mapEdges,
          onEditModeNodeTap: view.onEditModeNodeTap,
          onRemoveStopAtIndex: view.onRemoveStopAtIndex,
          onEngageWarp: view.onContinueRoute,
          onChartFrontierEdge: view.onChartFrontierEdge,
          onSaveRouteSlot: view.onSaveRouteSlot,
          onLoadRouteSlot: view.onLoadRouteSlot,
          showWipFeatures,
          onToggleShowWipFeatures,
        }}
      >
        {children}
      </Screen>
    </div>
  );
}

function renderShellScreen(
  state: GameState,
  view: HubView,
  bodyById: Record<string, CelestialBody>,
  gameTabCallbacks: GameTabProps,
  mapNodes: Record<string, StarNode>,
  mapEdges: RouteEdge[],
  showWipFeatures: boolean,
  onToggleShowWipFeatures: () => void
): React.ReactNode {
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
  switch (state.gamePhase) {
    case 'STAR_SYSTEM_HUB': {
      const { dispatch, node, summary, onContinueRoute } = view;
      return renderShell(
        state,
        renderStarSystemHub(state, view),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        showWipFeatures,
        onToggleShowWipFeatures,
        <StarSystemScreenActionDock
          hasSpaceport={node.hasSpaceport}
          routeSummary={summary}
          onOpenSpaceport={
            node.hasSpaceport
              ? () => dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
              : undefined
          }
          onContinueRoute={onContinueRoute}
          onSelectBody={(body: CelestialBody) =>
            dispatch({ type: 'SELECT_BODY', payload: { bodyId: body.id } })
          }
          showWipFeatures={showWipFeatures}
        />
      );
    }
    case 'SPACEPORT_WELCOME': {
      const { dispatch, node, summary, onContinueRoute } = view;
      return renderShell(
        state,
        renderSpaceportWelcome(state, view),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        showWipFeatures,
        onToggleShowWipFeatures,
        <SpaceportWelcomeScreenActionDock
          routeSummary={summary}
          onEnterMarket={() => dispatch({ type: 'ENTER_MARKET' })}
          onUndock={() => dispatch({ type: 'UNDOCK_TO_ORBIT' })}
          onContinueRoute={onContinueRoute}
        />
      );
    }
    case 'SPACEPORT_MARKET': {
      const { dispatch } = view;
      return renderShell(
        state,
        renderSpaceportMarket(state, dispatch),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        showWipFeatures,
        onToggleShowWipFeatures,
        <SpaceportMarketScreenActionDock onLeaveMarket={() => dispatch({ type: 'LEAVE_MARKET' })} />
      );
    }
    case 'ORBITING_BODY':
      return renderShell(
        state,
        renderOrbitingBody(state, view.dispatch, bodyById),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        showWipFeatures,
        onToggleShowWipFeatures,
        <OrbitingScreenActionDock
          onApproachLanding={() => view.dispatch({ type: 'APPROACH_LANDING' })}
          onBackToSystem={() => view.dispatch({ type: 'BACK_TO_SYSTEM' })}
          isScanned={state.scannedBodyIds.includes(state.selectedBodyId ?? '')}
        />
      );
    case 'LANDING_APPROACH':
      return renderShell(
        state,
        renderLandingApproach(state, view.dispatch, bodyById, false),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        showWipFeatures,
        onToggleShowWipFeatures,
        <LandingScreenActionDock
          onBackToOrbit={() => view.dispatch({ type: 'ABORT_LANDING' })}
          onLeave={() => view.dispatch({ type: 'BACK_TO_SYSTEM' })}
        />
      );
    case 'UNSAFE_RECOVERY':
      return renderShell(
        state,
        renderLandingApproach(state, view.dispatch, bodyById, true),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        showWipFeatures,
        onToggleShowWipFeatures,
        <LandingScreenActionDock
          onBackToOrbit={() => view.dispatch({ type: 'ABORT_LANDING' })}
          onLeave={() => view.dispatch({ type: 'BACK_TO_SYSTEM' })}
        />
      );
    case 'LANDED_MINING':
      return renderShell(
        state,
        renderLandedMining(state, view.dispatch, bodyById),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        showWipFeatures,
        onToggleShowWipFeatures,
        <MiningScreenActionDock onTakeOff={() => view.dispatch({ type: 'TAKE_OFF' })} />
      );
    default:
      return renderShell(
        state,
        null,
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        showWipFeatures,
        onToggleShowWipFeatures
      );
  }
}

/** Download a serialized save as a `.json` file (Export Save). */
function downloadSaveFile(json: string): void {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'space-idle-save.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function resolveWelcomeBackLine1(
  mapNodes: Record<string, StarNode>,
  resolution: OfflineResolution
): string {
  const { summary } = resolution;
  if (summary.mined) return `+${summary.mined.units} ${summary.mined.name} mined`;
  if (summary.arrivedAt) {
    const node = mapNodes[summary.arrivedAt];
    return `Arrived at ${node?.name ?? summary.arrivedAt}`;
  }
  return 'Transit progress updated';
}

interface RenderWelcomeBackPanelProps {
  welcomeBack: OfflineResolution;
  acknowledgeWelcomeBack: () => void;
  line1: string;
  line2: string;
}

function renderWelcomeBackPanel({
  welcomeBack,
  acknowledgeWelcomeBack,
  line1,
  line2,
}: RenderWelcomeBackPanelProps): React.ReactNode {
  return (
    <WelcomeBackModal
      open
      onClose={acknowledgeWelcomeBack}
      offlineDurationFormatted={formatElapsedDuration(welcomeBack.elapsedSeconds)}
      line1={line1}
      line2={line2}
    />
  );
}

// ── Root shell router ────────────────────────────────────────────────────────

export const App = () => {
  const {
    state,
    dispatch,
    welcomeBack,
    acknowledgeWelcomeBack,
    exportSave: exportSaveGame,
    importSave,
  } = usePersistentGame();
  const [showWipFeatures, setShowWipFeatures] = useState(false);
  const bodyById = useMemo(() => buildBodyMap(), []);
  const [mapNodes, setMapNodes] = useState<Record<string, StarNode>>(buildEngineNodes());
  const [mapEdges, setMapEdges] = useState<RouteEdge[]>(buildEngineEdges());
  const [, setRouteError] = useState<string | null>(null);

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

  const transitView: TransitView = {
    dispatch,
    destinationHasSpaceport,
    firstLegDurationSeconds: summary.legs[0]?.durationSeconds ?? 0,
  };

  const gameTabCallbacks: GameTabProps = {
    onViewGuide: () => {},
    onInstallGuide: () => {},
    onForceUpdate: () => {},
    onExportSave: () => downloadSaveFile(exportSaveGame()),
    onImportSave: (json) => {
      void importSave(json);
    },
    onNewRun: () => dispatch({ type: 'RESET_NEW_RUN' }),
  };

  let content: ReactNode;
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
  switch (state.gamePhase) {
    case 'INSTALL_GATE':
      content = renderInstallGate(dispatch, showWipFeatures);
      break;
    case 'IN_TRANSIT':
      content = renderStarTravel(state, transitView);
      break;
    case 'PIRATE_ENCOUNTER':
      content = renderPirateEncounter(dispatch);
      break;
    case 'PIRATE_LOSS':
      content = renderPirateLoss(state, dispatch);
      break;
    case 'CODEX_VICTORY':
      content = renderVictory(dispatch);
      break;
    default:
      content = renderShellScreen(
        state,
        view,
        bodyById,
        gameTabCallbacks,
        mapNodes,
        mapEdges,
        showWipFeatures,
        () => setShowWipFeatures((current: boolean) => !current)
      );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      {content}
      {welcomeBack
        ? renderWelcomeBackPanel({
            welcomeBack,
            acknowledgeWelcomeBack,
            line1: resolveWelcomeBackLine1(mapNodes, welcomeBack),
            line2: `+${welcomeBack.summary.energyRecharged} EN solar recharged`,
          })
        : null}
    </div>
  );
};

export default App;
