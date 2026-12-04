import { useMemo, useState, type ReactNode } from 'react';
import { useCentralizedTick } from '@/hooks/useCentralizedTick';
import { getVisibleDrawerTabs } from '@/lib/featureFlags';
import { gameReducer, type GameState, type GameAction } from '@/engine/gameStateMachine';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import {
  formatElapsedDuration,
  formatElapsedDurationDHMS,
  type OfflineResolution,
} from '@/engine/offlineProgression';
import {
  computeRouteSummary,
  removeRouteStopAtIndex,
  selectNodeInEditMode,
} from '@/engine/routeEngine';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import { getVisibleUniverseEdges, getVisibleUniverseNodes } from '@/engine/universeGenerator';
import type { CelestialBody as EngineCelestialBody } from '@/engine/gameStateMachine.types';
import { getPortMarket } from '@/lib/market';
import { cycleDurationForRarity, getElementBySymbol, type CelestialBody } from '@/lib/game';
import type { PeriodicElement } from '@/lib/elements';
import { TopHudBar } from '@/components/game/TopHudBar';
import { InstallScreen } from '@/components/screens/InstallScreen';
import { StarTravelScreen, StarTravelActionDock } from '@/components/screens/StarTravelScreen';
import { PirateScreen, PirateScreenActionDock } from '@/components/screens/PirateScreen';
import { PirateLossScreen } from '@/components/screens/PirateLossScreen';
import { VictoryScreen } from '@/components/screens/VictoryScreen';
import { WelcomeBackModal } from '@/components/screens/WelcomeBackModal';
import { Screen } from '@/components/layout/Screen';
import { StarSystemScreen, StarSystemActionDock } from '@/components/screens/StarSystemScreen';
import { SpaceportWelcomeScreen } from '@/components/screens/SpaceportWelcomeScreen';
import { SpaceportMarketScreen } from '@/components/screens/SpaceportMarketScreen';
import { OrbitingScreen, OrbitingActionDock } from '@/components/screens/OrbitingScreen';
import { LandingScreen, LandingApproachActionDock } from '@/components/screens/LandingScreen';
import { MiningScreen, MiningActionDock } from '@/components/screens/MiningScreen';
import {
  UnsafeRecoveryScreen,
  UnsafeRecoveryScreenActionDock,
} from '@/components/screens/UnsafeRecoveryScreen';
import { usePersistentGame } from '@/hooks/usePersistentGame';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';
import { formatLogEntry } from '@/components/layout/drawer/logFormat';
import type { BottomDrawerTabData } from '@/components/layout/BottomDrawer';

const ROUTE_SLOT_ID = 'slot-1';
const SCAN_DURATION_SECONDS = 30;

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

/** Map an engine celestial body to the screen-layer body shape. */
function toScreenBody(body: EngineCelestialBody): CelestialBody {
  return {
    id: body.id,
    name: body.name,
    type: body.kind,
    safety: body.safety === 'Safe' ? 'safe' : 'unsafe',
    preScanHints: [...body.resourceHints],
    scanned: false,
    minableElements: body.minableElements.map((symbol) => {
      const element = getElementBySymbol(symbol);
      return {
        symbol,
        extractionDuration: element ? cycleDurationForRarity(element.rarity) : 30,
      };
    }),
    landingDuration: body.kind === 'moon' ? 10 : 20,
  };
}

/** Lookup of a system's celestial bodies by id (minables populated post-scan). */
function buildBodyMap(bodies: readonly EngineCelestialBody[]): Record<string, CelestialBody> {
  const map: Record<string, CelestialBody> = {};
  for (const body of bodies) {
    map[body.id] = toScreenBody(body);
  }
  return map;
}

export type GameDispatch = (action: GameAction) => void;

interface HubView {
  dispatch: GameDispatch;
  node: StarNode;
  bodies: readonly CelestialBody[];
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

/** Pirate ambush progress shared by the screen body and its action dock. */
interface AmbushView {
  /** Whether the evasion meter is full (Continue Transit enabled). */
  resolved: boolean;
  /** Fired once the meter fills. */
  onResolved: () => void;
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

function renderStarTravel(
  state: GameState,
  view: TransitView,
  mapNodes: Record<string, StarNode>,
  gameTabCallbacks: GameTabProps,
  mapEdges: RouteEdge[],
  debug: BottomDrawerTabData['debug'],
  showWipFeatures: boolean,
  onToggleShowWipFeatures: () => void
) {
  const hop = state.activeHop;
  if (!hop) return null;
  const fromName = mapNodes[hop.fromNodeId]?.name ?? hop.fromNodeId;
  const toName = mapNodes[hop.toNodeId]?.name ?? hop.toNodeId;
  // Create a minimal HubView-compatible object for renderShell
  const transitNode = mapNodes[hop.fromNodeId] ?? {
    name: fromName,
    safety: 'Safe' as const,
    hasSpaceport: false,
    bodyCount: 0,
    resourceHints: [],
    isDiscovered: true,
    isFrontier: false,
    x: 0,
    y: 0,
  };
  const shellView: HubView = {
    dispatch: view.dispatch,
    node: transitNode,
    bodies: [],
    summary: {
      legs: [],
      totalDistanceLY: 0,
      totalEnergyCost: 0,
      totalDurationSeconds: 0,
      canAfford: true,
      energyShortfall: 0,
    },
    onContinueRoute: () => {},
    onEditModeNodeTap: () => {},
    onRemoveStopAtIndex: () => {},
    onChartFrontierEdge: () => {},
    onSaveRouteSlot: () => {},
    onLoadRouteSlot: () => {},
  };
  return renderShell(
    state,
    <StarTravelScreen
      fromNodeId={hop.fromNodeId}
      toNodeId={hop.toNodeId}
      legDurationSeconds={view.firstLegDurationSeconds}
      energyCost={hop.energyCost}
      remainingSeconds={hop.remainingSeconds}
      legsRemaining={Math.max(0, state.activeRoute.length - 1)}
      systemName={`Traveling ${fromName} → ${toName}`}
      credits={state.credits}
      energy={state.currentEnergy}
      regenLabel={'+1.0 EN/m'}
    />,
    gameTabCallbacks,
    shellView,
    mapNodes,
    mapEdges,
    debug,
    showWipFeatures,
    onToggleShowWipFeatures,
    <StarTravelActionDock
      comboTier={0}
      secondsPerTap={1}
      onTimeSkip={(comboTier) => view.dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })}
      onCancelHop={() => view.dispatch({ type: 'CANCEL_HOP' })}
    />
  );
}

/** Ambush countdown duration in seconds (defensive: Sol-origin hops never ambush). */
const AMBUSH_COUNTDOWN_SECONDS = 30;

function renderPirateEncounter(
  state: GameState,
  dispatch: GameDispatch,
  mapNodes: Record<string, StarNode>,
  onResolved: () => void
) {
  const hopDest = state.activeHop
    ? (mapNodes[state.activeHop.toNodeId]?.name ?? state.activeHop.toNodeId)
    : state.currentLocationId;
  return (
    <PirateScreen
      ambushRemainingSeconds={state.ambushRemainingSeconds}
      systemName={`Pirate Ambush — Traveling to ${hopDest}`}
      credits={state.credits}
      energy={state.currentEnergy}
      regenLabel={'+1.0 EN/m'}
      onResolved={onResolved}
      onTimeSkip={(comboTier) => dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })}
    />
  );
}

function renderPirateLoss(
  state: GameState,
  dispatch: GameDispatch,
  mapNodes: Record<string, StarNode>
) {
  const empty = totalCargoUnits(state.cargo) === 0;
  const stolen = cargoSlots(state.cargo).map((slot) => {
    const el = getElementBySymbol(slot.symbol);
    return { symbol: slot.symbol, name: el?.name ?? slot.symbol, quantity: slot.quantity };
  });
  const hopDest = state.activeHop
    ? (mapNodes[state.activeHop.toNodeId]?.name ?? state.activeHop.toNodeId)
    : state.currentLocationId;
  return (
    <PirateLossScreen
      stolenCargo={stolen}
      energy={state.currentEnergy}
      maxEnergy={state.maxEnergy}
      systemName={`Cargo Lost Traveling to ${hopDest}`}
      credits={state.credits}
      hasEmptyHold={empty}
      regenLabel={'+1.0 EN/m'}
      onContinueTransit={() =>
        dispatch({
          type: 'ACKNOWLEDGE_PIRATE_LOSS',
          payload: { stolenCargo: {} },
        })
      }
    />
  );
}

function renderVictory(state: GameState, dispatch: GameDispatch) {
  return (
    <VictoryScreen
      systemName="Victory"
      credits={state.credits}
      energy={state.currentEnergy}
      onEndlessMode={() => dispatch({ type: 'CONTINUE_ENDLESS_MODE' })}
      onInspectCodex={() => {}}
      onNewRun={() => dispatch({ type: 'RESET_NEW_RUN' })}
    />
  );
}

// ── Composite Screen shell (TopHudBar + phase screen + 6-tab BottomDrawer) ─

function renderStarSystemHub(state: GameState, view: HubView) {
  const { dispatch, node, bodies, summary } = view;
  return (
    <StarSystemScreen
      systemName={node.name}
      hudSystemName="Star System Hub"
      credits={state.credits}
      energy={state.currentEnergy}
      systemSafety={node.safety}
      hasSpaceport={node.hasSpaceport}
      bodies={bodies}
      routeSummary={summary}
      onSelectBody={(body) => dispatch({ type: 'SELECT_BODY', payload: { bodyId: body.id } })}
      onOpenSpaceport={
        node.hasSpaceport
          ? () => dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
          : undefined
      }
    />
  );
}

function renderSpaceportWelcome(state: GameState, view: HubView) {
  const { dispatch, node, summary, onContinueRoute } = view;
  return (
    <SpaceportWelcomeScreen
      systemName={node.name}
      hudSystemName={`In Space Port ${node.name}`}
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

function renderSpaceportMarket(
  state: GameState,
  dispatch: GameDispatch,
  mapNodes: Record<string, StarNode>
) {
  const market = getPortMarket(state.currentLocationId);
  const systemName = mapNodes[state.currentLocationId]?.name ?? state.currentLocationId;
  return (
    <SpaceportMarketScreen
      systemName={`In Space Port ${systemName}`}
      credits={state.credits}
      energy={state.currentEnergy}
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

function renderOrbitingBody(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>,
  systemName: string
) {
  const bodyId = state.selectedBodyId ?? '';
  const body = bodyById[bodyId];
  const scanned = state.scannedBodyIds.includes(bodyId);
  return (
    <OrbitingScreen
      bodyName={body?.name ?? bodyId ?? 'Body'}
      systemName="Orbiting Body"
      credits={state.credits}
      energy={state.currentEnergy}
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
      scanProgress={0} // Controlled by action dock
      scanComplete={scanned}
      scanRemainingSeconds={SCAN_DURATION_SECONDS} // Controlled by action dock
    />
  );
}

function renderLandingApproach(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>
): ReactNode {
  const bodyId = state.selectedBodyId ?? '';
  const body = bodyById[bodyId];
  const safety = body?.safety ?? 'safe';
  const safetyAction = body?.safety === 'safe' ? 'Safe' : 'Unsafe';
  const bodyLandingDuration = body?.landingDuration ?? 20;
  const descentComplete =
    state.gamePhase === 'LANDED_MINING' || state.gamePhase === 'UNSAFE_RECOVERY';
  return (
    <LandingScreen
      bodyName={body?.name ?? bodyId ?? 'Body'}
      systemName="Landing Approach"
      credits={state.credits}
      energy={state.currentEnergy}
      safety={safety}
      landingDurationSeconds={bodyLandingDuration}
      descentProgress={0} // Controlled by action dock
      descentComplete={descentComplete}
      descentRemainingSeconds={bodyLandingDuration} // Controlled by action dock
    />
  );
}

/** UNSAFE_RECOVERY — standard docked recovery screen (hull loss + tow CTA). */
function renderUnsafeRecovery(state: GameState, totalElements: number) {
  return (
    <UnsafeRecoveryScreen
      systemName="Unsafe Recovery"
      credits={state.credits}
      energy={state.currentEnergy}
      cargoHold={cargoSlots(state.cargo)}
      discoveredCount={state.discoveredElementIds.length}
      totalElements={totalElements}
    />
  );
}

function renderLandedMining(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>,
  systemName: string
) {
  const element = state.miningElement ? getElementBySymbol(state.miningElement) : undefined;
  const body = state.selectedBodyId ? bodyById[state.selectedBodyId] : undefined;
  const elements = (body?.minableElements ?? [])
    .map((minable) => getElementBySymbol(minable.symbol))
    .filter((element): element is PeriodicElement => element !== undefined);
  return (
    <MiningScreen
      bodyName={body?.name ?? state.selectedBodyId ?? 'Surface'}
      systemName="Landed Mining"
      credits={state.credits}
      energy={state.currentEnergy}
      elements={elements}
      selectedElement={element ?? null}
      cargo={state.cargo}
      onSelectElement={(symbol) =>
        dispatch({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } })
      }
      onCycleComplete={({ elementSymbol, atomicNumber }) =>
        dispatch({
          type: 'ADVANCE_MINING',
          payload: { elementSymbol, units: 1, atomicNumber },
        })
      }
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
  debug: BottomDrawerTabData['debug'],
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
      <Screen
        systemName={view.node.name}
        credits={credits}
        energy={currentEnergy}
        maxEnergy={maxEnergy}
        showStatusBar={false}
        tabs={['nav', 'cargo', 'codex', 'log', 'game', 'debug']}
        // TopHudBar is rendered inside each screen component (~54 px fixed). Push Screen
        // content down so the BottomDrawer never renders under the status bar.
        className="pt-14"
        actionDock={actionDock}
        drawerData={{
          currentLocationId,
          activeRoute: [...activeRoute],
          cargoHold: cargoSlots(cargo),
          discoveredElementIds,
          // Captain's Log: actual state-transition log entries from the live
          // logStorage mirror (synchronous — no IndexedDB await during render).
          logEntries:
            debug?.getLogSnapshotSync()?.entries.map((entry) =>
              formatLogEntry({
                timestampMs: entry.timestampMs,
                fromPhase: entry.fromPhase,
                toPhase: entry.toPhase,
                action: entry.action as
                  { type: string; payload?: Record<string, unknown> } | undefined,
              })
            ) ?? [],
          game: gameTabCallbacks,
          nodes: mapNodes,
          edges: mapEdges,
          onEditModeNodeTap: view.onEditModeNodeTap,
          onRemoveStopAtIndex: view.onRemoveStopAtIndex,
          onEngageWarp: view.onContinueRoute,
          onChartFrontierEdge: view.onChartFrontierEdge,
          onSaveRouteSlot: view.onSaveRouteSlot,
          onLoadRouteSlot: view.onLoadRouteSlot,
          debug,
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
  debug: BottomDrawerTabData['debug'],
  showWipFeatures: boolean,
  onToggleShowWipFeatures: () => void,
  ambush: AmbushView
): React.ReactNode {
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- exhaustive over GamePhase union
  switch (state.gamePhase) {
    case 'STAR_SYSTEM_HUB': {
      const hasSpaceport = view.node.hasSpaceport;
      return renderShell(
        state,
        renderStarSystemHub(state, view),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
        showWipFeatures,
        onToggleShowWipFeatures,
        <StarSystemActionDock
          hasSpaceport={hasSpaceport}
          routeSummary={view.summary}
          onOpenSpaceport={
            hasSpaceport
              ? () => view.dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
              : undefined
          }
          onContinueRoute={view.onContinueRoute}
        />
      );
    }
    case 'SPACEPORT_WELCOME':
      return renderShell(
        state,
        renderSpaceportWelcome(state, view),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
        showWipFeatures,
        onToggleShowWipFeatures
      );
    case 'SPACEPORT_MARKET':
      return renderShell(
        state,
        renderSpaceportMarket(state, view.dispatch, mapNodes),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
        showWipFeatures,
        onToggleShowWipFeatures
      );
    case 'ORBITING_BODY': {
      const bodyId = state.selectedBodyId ?? '';
      const body = bodyById[bodyId];
      const scanned = state.scannedBodyIds.includes(bodyId);
      const scanComplete = state.scanRemainingSeconds <= 0;
      return renderShell(
        state,
        renderOrbitingBody(state, view.dispatch, bodyById, view.node.name),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
        showWipFeatures,
        onToggleShowWipFeatures,
        <OrbitingActionDock
          isScanned={scanned}
          scanRemainingSeconds={state.scanRemainingSeconds}
          scanComplete={scanComplete}
          onTimeSkip={(comboTier) =>
            view.dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })
          }
          onApproachLanding={() => view.dispatch({ type: 'APPROACH_LANDING' })}
          onBackToSystem={() => view.dispatch({ type: 'BACK_TO_SYSTEM' })}
        />
      );
    }
    case 'LANDING_APPROACH': {
      const bodyId = state.selectedBodyId ?? '';
      const body = bodyById[bodyId];
      const safety = body?.safety ?? 'safe';
      const safetyAction = safety === 'safe' ? 'Safe' : 'Unsafe';
      const bodyLandingDuration = body?.landingDuration ?? 20;
      const descentComplete = state.descentRemainingSeconds <= 0;
      return renderShell(
        state,
        renderLandingApproach(state, view.dispatch, bodyById),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
        showWipFeatures,
        onToggleShowWipFeatures,
        <LandingApproachActionDock
          landingDurationSeconds={bodyLandingDuration}
          descentRemainingSeconds={state.descentRemainingSeconds}
          descentComplete={descentComplete}
          safety={safety}
          onTimeSkip={(comboTier) =>
            view.dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })
          }
          onBackToOrbit={() => view.dispatch({ type: 'ABORT_LANDING' })}
          onLeave={() => view.dispatch({ type: 'BACK_TO_SYSTEM' })}
        />
      );
    }
    case 'UNSAFE_RECOVERY':
      return renderShell(
        state,
        renderUnsafeRecovery(state, TOTAL_CODEX_ELEMENTS),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
        showWipFeatures,
        onToggleShowWipFeatures,
        <UnsafeRecoveryScreenActionDock
          onAccept={() => view.dispatch({ type: 'ACCEPT_TOW_RECOVERY' })}
        />
      );
    case 'PIRATE_ENCOUNTER': {
      return renderShell(
        state,
        renderPirateEncounter(state, view.dispatch, mapNodes, ambush.onResolved),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
        showWipFeatures,
        onToggleShowWipFeatures,
        <PirateScreenActionDock
          ambushRemainingSeconds={state.ambushRemainingSeconds}
          onTimeSkip={(comboTier) =>
            view.dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })
          }
          onContinueTransit={() =>
            view.dispatch({ type: 'EVADE_PULSE', payload: { evaded: true } })
          }
          onResolved={() =>
            view.dispatch({
              type: 'ACKNOWLEDGE_PIRATE_LOSS',
              payload: { stolenCargo: {} as Readonly<Record<string, number>> },
            })
          }
        />
      );
    }
    case 'LANDED_MINING':
      return renderShell(
        state,
        renderLandedMining(state, view.dispatch, bodyById, view.node.name),
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
        showWipFeatures,
        onToggleShowWipFeatures,
        <MiningActionDock onTakeOff={() => view.dispatch({ type: 'TAKE_OFF' })} />
      );
    default:
      return renderShell(
        state,
        null,
        gameTabCallbacks,
        view,
        mapNodes,
        mapEdges,
        debug,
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
}

function renderWelcomeBackPanel({
  welcomeBack,
  acknowledgeWelcomeBack,
  line1,
}: RenderWelcomeBackPanelProps): React.ReactNode {
  return (
    <WelcomeBackModal
      open
      onClose={acknowledgeWelcomeBack}
      offlineDurationDHMS={formatElapsedDurationDHMS(welcomeBack.elapsedSeconds)}
      line1={line1}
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
    getLogSnapshotSync,
    copyLogs,
    copyError,
  } = usePersistentGame();
  const [showWipFeatures, setShowWipFeatures] = useState(false);
  // Tick speed multiplier for testing (1x = real-time, higher = fast-forward)
  const [tickSpeedMultiplier, setTickSpeedMultiplier] = useState(1);
  // Pirate ambush evasion progress: the screen body reports "meter full" so the
  // action dock can enable Continue Transit. Keyed by phase + hop so a later
  // ambush starts locked again without an effect-driven reset.
  const ambushKey = `${state.gamePhase}:${state.activeHop?.fromNodeId ?? ''}:${
    state.activeHop?.toNodeId ?? ''
  }`;
  const [ambush, setAmbush] = useState<{ key: string; resolved: boolean }>({
    key: '',
    resolved: false,
  });
  const ambushResolved = ambush.key === ambushKey && ambush.resolved;

  // ── Centralized tick loop (single RAF-driven clock) ─────────────────────────
  // Dispatches a TICK action with deltaMs/deltaSeconds into the pure reducer.
  // All foreground time progression (transit, mining, scanning, energy regen)
  // flows through this one loop. Supports a configurable speed multiplier for
  // testing/fast-forwarding.
  useCentralizedTick({
    state,
    dispatch,
    speedMultiplier: tickSpeedMultiplier,
  });

  const systemBodies = state.universeBodies[state.currentLocationId] ?? [];
  const bodyById = useMemo(() => buildBodyMap(systemBodies), [systemBodies]);
  const screenBodies = useMemo(() => systemBodies.map(toScreenBody), [systemBodies]);
  // Fog of war: only revealed systems reach the map. Revealed systems render as
  // discovered so the player can see and tap the frontier they have uncovered.
  const mapNodes = useMemo<Record<string, StarNode>>(() => {
    const visible = getVisibleUniverseNodes(state.universeNodes, state.revealedNodeIds);
    return Object.fromEntries(
      Object.entries(visible).map(([id, mapNode]) => [id, { ...mapNode, isDiscovered: true }])
    );
  }, [state.universeNodes, state.revealedNodeIds]);
  const mapEdges = useMemo<RouteEdge[]>(
    () => [...getVisibleUniverseEdges(state.universeEdges, state.revealedNodeIds)],
    [state.universeEdges, state.revealedNodeIds]
  );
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
    // The engine owns both the affordability guard and the fog-of-war reveal;
    // the full graph already lives in the persisted universe.
    const preview = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId },
    });
    if (preview.currentEnergy === state.currentEnergy) return;
    dispatch({ type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId } });
  };

  const handleSaveRouteSlot = () =>
    dispatch({ type: 'SAVE_ROUTE_SLOT', payload: { slotId: ROUTE_SLOT_ID } });
  const handleLoadRouteSlot = () =>
    dispatch({ type: 'LOAD_ROUTE_SLOT', payload: { slotId: ROUTE_SLOT_ID } });

  const view: HubView = {
    dispatch,
    node,
    bodies: screenBodies,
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
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- exhaustive over GamePhase union
  switch (state.gamePhase) {
    case 'INSTALL_GATE':
      content = renderInstallGate(dispatch, showWipFeatures);
      break;
    case 'IN_TRANSIT':
      content = renderStarTravel(
        state,
        transitView,
        mapNodes,
        gameTabCallbacks,
        mapEdges,
        { getLogSnapshotSync, copyLogs, copyError },
        showWipFeatures,
        () => setShowWipFeatures((current: boolean) => !current)
      );
      break;
    case 'PIRATE_LOSS':
      content = renderPirateLoss(state, dispatch, mapNodes);
      break;
    case 'CODEX_VICTORY':
      content = renderVictory(state, dispatch);
      break;
    default:
      content = renderShellScreen(
        state,
        view,
        bodyById,
        gameTabCallbacks,
        mapNodes,
        mapEdges,
        { getLogSnapshotSync, copyLogs, copyError },
        showWipFeatures,
        () => setShowWipFeatures((current: boolean) => !current),
        {
          resolved: ambushResolved,
          onResolved: () => setAmbush({ key: ambushKey, resolved: true }),
        }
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
          })
        : null}
    </div>
  );
};

export default App;
