import { useMemo, useState, type ReactNode } from 'react';
import { useCentralizedTick } from '@/hooks/useCentralizedTick';
import { useRouteHandlers } from '@/hooks/useRouteHandlers';
import { useCopilotSession } from '@/hooks/useCopilotSession';
import type { GameState } from '@/engine/gameStateMachine';
import { GAME_CONSTANTS, TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { computePirateToll } from '@/engine/pirates';
import { formatElapsedDurationDHMS, type OfflineResolution } from '@/engine/offlineProgression';
import { computeRouteSummary, deriveActiveTransitVisual } from '@/engine/routeEngine';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import { buildKnownMapView } from '@/lib/knownMap';
import type {
  CelestialBody as EngineCelestialBody,
  ContractListing,
  ExpiredContractNotice,
  GameDispatch,
} from '@/engine/gameStateMachine.types';
import type { LogEntry as LogEntryRecord } from '@/lib/logStorage';
import { getPortMarket } from '@/lib/market';
import { cycleDurationForRarity, getElementBySymbol, type CelestialBody } from '@/lib/game';
import type { PeriodicElement } from '@/lib/elements';
import { InstallScreen, InstallActionDock } from '@/components/screens/InstallScreen';
import { StarTravelScreen, StarTravelActionDock } from '@/components/screens/StarTravelScreen';
import { PirateScreen, PirateScreenActionDock } from '@/components/screens/PirateScreen';
import { PirateLossScreen, PirateLossActionDock } from '@/components/screens/PirateLossScreen';
import { VictoryScreen, VictoryActionDock } from '@/components/screens/VictoryScreen';
import { resolveHudRegenLabel, resolveHudTitle } from '@/lib/hudTitle';
import { resolveHelpText } from '@/lib/helpText';
import {
  WelcomeBackModal,
  type WelcomeBackExpiredContract,
} from '@/components/screens/WelcomeBackModal';
import { Screen, type DrawerTabId } from '@/components/layout/Screen';
import { PwaUpdatePrompt } from '@/components/layout/PwaUpdateBanner';
import { StarSystemScreen } from '@/components/screens/StarSystemScreen';
import { StarSystemActionDock } from '@/components/screens/StarSystemActionDock';
import {
  SpaceportWelcomeScreen,
  SpaceportWelcomeActionDock,
} from '@/components/screens/SpaceportWelcomeScreen';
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
import {
  createLogNames,
  formatContractExpiredEntries,
  formatLogEntry,
  type ContractAlertEntry,
  type LogEntry,
  type LogNames,
} from '@/components/layout/drawer/logFormat';
import type { HelpBarAlert } from '@/components/elements/HelpBar';
import {
  SpaceportJobBoardScreen,
  SpaceportJobBoardActionDock,
} from '@/components/contracts/SpaceportJobBoardScreen';
import { getAvailableContractsForPort, getContractRoutes } from '@/engine/contractEngine';
import {
  buildDeliveryItems,
  formatExpiredContractMessage,
  formatRoute,
  type DeliveryItem,
  type SystemNameResolver,
} from '@/lib/contractView';
import type { BottomDrawerTabData, DrawerState } from '@/components/layout/BottomDrawer';
import { summarizeSystem } from '@/lib/systemSummary';
import { buildProbesView, type ProbesView } from '@/lib/probeView';
import { resolveHudStats } from '@/lib/hudStats';
import { selectAchievementsViewModel, toMilestoneSnapshot } from '@/lib/achievements';
import { downloadTextFile } from '@/lib/downloadFile';
import type { ChatTabProps } from '@/components/layout/drawer/ChatTab';

/** Player-facing Log rows for the raw transition log; noise entries (taps, toggles) drop out. */
function buildLogEntries(entries: readonly LogEntryRecord[], names: LogNames): LogEntry[] {
  return entries.flatMap((entry) => {
    const row = formatLogEntry(
      { ...entry, action: entry.action as { type: string; payload?: Record<string, unknown> } },
      names
    );
    return row ? [row] : [];
  });
}

/** Orbital scan progress (0-100) from the engine's remaining-seconds timer. */
function scanProgressPercent(scanned: boolean, remainingSeconds: number): number {
  if (scanned) return 100;
  const total = GAME_CONSTANTS.BODY_SCAN_DURATION_SECONDS;
  return Math.round(Math.min(1, Math.max(0, 1 - remainingSeconds / total)) * 100);
}

/** Landing descent progress (0-100) from the engine's remaining-seconds timer. */
function descentProgressPercent(totalSeconds: number, remainingSeconds: number): number {
  if (totalSeconds <= 0) return 100;
  return Math.round(Math.min(1, Math.max(0, 1 - remainingSeconds / totalSeconds)) * 100);
}

function cargoSlots(cargo: Readonly<Record<string, number>>) {
  return Object.entries(cargo).map(([symbol, quantity]) => ({ symbol, quantity }));
}

function totalCargoUnits(cargo: Readonly<Record<string, number>>): number {
  return Object.values(cargo).reduce((sum, qty) => sum + qty, 0);
}

/** Map an engine celestial body to the screen-layer body shape. */
function toScreenBody(body: EngineCelestialBody, scanned: boolean): CelestialBody {
  return {
    id: body.id,
    name: body.name,
    type: body.kind,
    parentBodyId: body.parentBodyId,
    safety: body.safety === 'Safe' ? 'safe' : 'unsafe',
    preScanHints: [...body.resourceHints],
    scanned,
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
function buildBodyMap(
  bodies: readonly EngineCelestialBody[],
  scannedBodyIds: readonly string[]
): Record<string, CelestialBody> {
  const map: Record<string, CelestialBody> = {};
  for (const body of bodies) {
    map[body.id] = toScreenBody(body, scannedBodyIds.includes(body.id));
  }
  return map;
}

function toProbeAlert({ report }: ProbesView): HelpBarAlert | undefined {
  return report ? { ...report, variant: 'probe' } : undefined;
}

/** Shell-owned help bar: current help copy (undefined when hidden) and its Debug-tab toggle. */
interface HelpBarControl {
  text: string | undefined;
  visible: boolean;
  onToggle: () => void;
  /** Expired-contract warning that takes over the help slot until dismissed. */
  alert?: HelpBarAlert;
}

/** Everything the contract UI reads, resolved once per render from engine state. */
interface ContractsView {
  nameOf: SystemNameResolver;
  /** Fog-of-war filtered listings at the current port (engine `getAvailableContractsForPort`). */
  listings: readonly ContractListing[];
  /** System ids from this port to each listing's destination (engine `getContractRoutes`). */
  routes: Readonly<Record<string, readonly string[]>>;
  deliveries: readonly DeliveryItem[];
  onAccept: (listing: ContractListing) => void;
  onComplete: (contractId: string) => void;
}

/** Shell-owned drawer state, so docks can open the drawer (e.g. Open Star Chart). */
interface DrawerControl {
  helpBar: HelpBarControl;
  state: DrawerState;
  activeTab: DrawerTabId;
  onStateChange: (state: DrawerState) => void;
  onActiveTabChange: (tab: DrawerTabId) => void;
  /** Slide the Nav tab (star chart) open over the current screen. */
  openStarChart: () => void;
  /** High-priority CONTRACT_EXPIRED Log entries and how many are still unread. */
  contractAlerts: ContractAlertEntry[];
  unreadLogAlerts: number;
  /** Co-Pilot chat session (ephemeral; lifted here so it survives tab switches). */
  chat: ChatTabProps;
}

interface HubView {
  dispatch: GameDispatch;
  drawer: DrawerControl;
  contracts: ContractsView;
  probes: ProbesView;
  node: StarNode;
  bodies: readonly CelestialBody[];
  /** Hub-only preview selection (tap a body for details; Go to … commits). Not game state. */
  hubBodyId: string | null;
  onHubBodySelect: (bodyId: string | null) => void;
  summary: RouteSummary;
  onContinueRoute: () => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onRemoveStopAtIndex: (legIndex: number) => void;
  onClearRoute: () => void;
  /** Non-blocking hint from the last rejected route tap. */
  routeError: string | null;
  isCurrentSystemScanned: boolean;
  onScanSystem: () => void;
}

interface TransitView {
  dispatch: GameDispatch;
  drawer: DrawerControl;
  contracts: ContractsView;
  probes: ProbesView;
  destinationHasSpaceport: boolean;
  firstLegDurationSeconds: number;
}

// ── Full-screen / dedicated views ────────────────────────────────────────────

function renderInstallGate(
  dispatch: GameDispatch,
  showWipFeatures: boolean,
  helpBar: HelpBarControl,
  chat: ChatTabProps
) {
  const gameTabCallbacks = buildGameTabCallbacks(
    dispatch,
    () => '{}',
    () => false
  );
  const gameTabProps: GameTabProps = {
    ...gameTabCallbacks,
    showHelpBar: helpBar.visible,
    onToggleShowHelpBar: helpBar.onToggle,
  };
  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <Screen
        showStatusBar={false}
        helpText={helpBar.text}
        tabs={['nav', 'cargo', 'chat', 'log', 'game', 'debug']}
        actionDock={
          <InstallActionDock
            showWipFeatures={showWipFeatures}
            onDismiss={() =>
              dispatch({
                type: 'COMPLETE_INSTALL',
                payload: { isStandalone: true, existingRun: false },
              })
            }
          />
        }
        drawerData={{
          game: gameTabProps,
          chat,
        }}
      >
        <InstallScreen />
      </Screen>
    </div>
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
  // Time-skip arrival must resolve the same way a tick arrival does.
  const destinationHasSpaceport = Boolean(state.universeNodes[hop.toNodeId]?.hasSpaceport);
  const fromName = state.universeNodes[hop.fromNodeId]?.name ?? hop.fromNodeId;
  const toName = state.universeNodes[hop.toNodeId]?.name ?? hop.toNodeId;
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
    drawer: view.drawer,
    contracts: view.contracts,
    probes: view.probes,
    node: transitNode,
    bodies: [],
    hubBodyId: null,
    onHubBodySelect: () => {},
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
    onClearRoute: () => {},
    routeError: null,
    isCurrentSystemScanned: true,
    onScanSystem: () => {},
  };
  return renderShell(
    state,
    <StarTravelScreen
      fromName={fromName}
      toName={toName}
      legDurationSeconds={view.firstLegDurationSeconds}
      energyCost={hop.energyCost}
      remainingSeconds={hop.remainingSeconds}
      legsRemaining={Math.max(0, state.activeRoute.length - 1)}
      fromInfo={summarizeSystem(
        fromName,
        state.universeBodies[hop.fromNodeId] ?? [],
        state.scannedBodyIds
      )}
      toInfo={summarizeSystem(
        toName,
        state.universeBodies[hop.toNodeId] ?? [],
        state.scannedBodyIds
      )}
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
      onTimeSkip={(comboTier) =>
        view.dispatch({
          type: 'TIME_SKIP_CLICK',
          payload: { comboTier, destinationHasSpaceport },
        })
      }
      onCancelHop={() => view.dispatch({ type: 'CANCEL_HOP' })}
    />,
    view.dispatch
  );
}

function renderPirateEncounter(state: GameState) {
  return <PirateScreen evasionProgress={state.evasionProgress} />;
}

function renderPirateLoss(state: GameState) {
  const empty = totalCargoUnits(state.cargo) === 0;
  // The engine decides the toll; show exactly what ACKNOWLEDGE_PIRATE_LOSS will take.
  const stolen = cargoSlots(computePirateToll(state.cargo)).map((slot) => {
    const el = getElementBySymbol(slot.symbol);
    return { symbol: slot.symbol, name: el?.name ?? slot.symbol, quantity: slot.quantity };
  });
  return <PirateLossScreen stolenCargo={stolen} hasEmptyHold={empty} />;
}

function renderVictory() {
  return <VictoryScreen />;
}

// ── Composite Screen shell (TopHudBar + phase screen + 6-tab BottomDrawer) ─

function renderStarSystemHub(state: GameState, view: HubView) {
  const { node, bodies, summary } = view;
  return (
    <StarSystemScreen
      systemName={node.name}
      systemId={node.id}
      originalSeed={state.originalSeed}
      systemSafety={view.isCurrentSystemScanned ? node.safety : undefined}
      hasSpaceport={node.hasSpaceport}
      bodies={bodies}
      routeSummary={summary}
      selectedBodyId={view.hubBodyId}
      onSelectBody={(body) => view.onHubBodySelect(body.id)}
      onOpenSpaceport={
        node.hasSpaceport
          ? () => view.dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
          : undefined
      }
      deliveries={view.contracts.deliveries}
      nameOf={view.contracts.nameOf}
      onCompleteContract={view.contracts.onComplete}
    />
  );
}

function renderSpaceportWelcome(view: HubView) {
  return (
    <SpaceportWelcomeScreen
      systemName={view.node.name}
      deliveries={view.contracts.deliveries}
      nameOf={view.contracts.nameOf}
      onCompleteContract={view.contracts.onComplete}
    />
  );
}

function renderSpaceportWelcomeDock(view: HubView) {
  const { dispatch } = view;
  return (
    <SpaceportWelcomeActionDock
      routeSummary={view.summary}
      deliveries={view.contracts.deliveries}
      onEnterMarket={() => dispatch({ type: 'ENTER_MARKET' })}
      onUndock={() => dispatch({ type: 'UNDOCK_TO_ORBIT' })}
      onContinueRoute={view.onContinueRoute}
      onOpenStarMap={view.drawer.openStarChart}
      onOpenJobBoard={() => dispatch({ type: 'ENTER_JOB_BOARD' })}
      probeLaunch={view.probes.launch}
    />
  );
}

function renderSpaceportJobBoard(state: GameState, view: HubView) {
  const { listings, routes, deliveries, nameOf, onAccept, onComplete } = view.contracts;
  return (
    <SpaceportJobBoardScreen
      systemName={view.node.name}
      credits={state.credits}
      listings={listings}
      routes={routes}
      deliveries={deliveries}
      nameOf={nameOf}
      onAccept={onAccept}
      onComplete={onComplete}
    />
  );
}

function renderSpaceportMarket(
  state: GameState,
  dispatch: GameDispatch,
  probes: ProbesView,
  shell: (content: React.ReactNode, actionDock?: React.ReactNode) => React.ReactNode
) {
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
      probeBay={probes.bay}
    >
      {({ content, dock }) => shell(content, dock)}
    </SpaceportMarketScreen>
  );
}

function renderOrbitingBody(
  state: GameState,
  dispatch: GameDispatch,
  bodyById: Record<string, CelestialBody>,
  _systemName: string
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
      scanProgress={scanProgressPercent(scanned, state.scanRemainingSeconds)}
      scanComplete={scanned}
      scanRemainingSeconds={state.scanRemainingSeconds}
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
  const bodyLandingDuration = body?.landingDuration ?? 20;
  const remaining = state.descentRemainingSeconds;
  return (
    <LandingScreen
      bodyName={body?.name ?? bodyId ?? 'Body'}
      safety={safety}
      landingDurationSeconds={bodyLandingDuration}
      descentProgress={descentProgressPercent(bodyLandingDuration, remaining)}
      descentComplete={remaining <= 0}
      descentRemainingSeconds={remaining}
    />
  );
}

/** UNSAFE_RECOVERY — standard docked recovery screen (hull loss + tow CTA). */
function renderUnsafeRecovery(state: GameState, totalElements: number) {
  return (
    <UnsafeRecoveryScreen
      credits={state.credits}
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
  _systemName: string
) {
  const element = state.miningElement ? getElementBySymbol(state.miningElement) : undefined;
  const body = state.selectedBodyId ? bodyById[state.selectedBodyId] : undefined;
  const elements = (body?.minableElements ?? [])
    .map((minable) => getElementBySymbol(minable.symbol))
    .filter((element): element is PeriodicElement => element !== undefined);
  return (
    <MiningScreen
      bodyName={body?.name ?? state.selectedBodyId ?? 'Surface'}
      credits={state.credits}
      elements={elements}
      selectedElement={element ?? null}
      cargo={state.cargo}
      onSelectElement={(symbol) =>
        dispatch({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } })
      }
      cycleProgressSeconds={state.miningProgressSeconds}
    />
  );
}

/** Active screen title for the Top HUD, derived from the engine phase + hop. */
function resolveShellHudTitle(
  state: GameState,
  locationName: string,
  mapNodes: Record<string, StarNode>,
  bodyName?: string
): string {
  const hop = state.activeHop;
  return resolveHudTitle({
    gamePhase: state.gamePhase,
    locationName,
    hopFromName: hop ? (mapNodes[hop.fromNodeId]?.name ?? hop.fromNodeId) : undefined,
    hopToName: hop ? (mapNodes[hop.toNodeId]?.name ?? hop.toNodeId) : undefined,
    bodyName,
  });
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
  actionDock?: React.ReactNode,
  dispatch?: GameDispatch
): React.ReactNode {
  const {
    credits,
    currentEnergy,
    currentLocationId,
    cargo,
    discoveredElementIds,
    activeRoute,
    maxEnergy,
  } = state;
  const achievementsViewModel = selectAchievementsViewModel(toMilestoneSnapshot(state));
  const selectedBodyName = view.bodies.find((body) => body.id === state.selectedBodyId)?.name;

  // Debug tab handlers for credits/energy
  const handleSetCredits = (value: number) => {
    dispatch?.({ type: 'DEBUG_SET_CREDITS', payload: { credits: value } });
  };
  const handleSetEnergy = (value: number) => {
    dispatch?.({ type: 'DEBUG_SET_ENERGY', payload: { energy: value } });
  };

  // Game tab gets the help bar toggle
  const gameTabProps: GameTabProps = {
    ...gameTabCallbacks,
    showHelpBar: view.drawer.helpBar.visible,
    onToggleShowHelpBar: view.drawer.helpBar.onToggle,
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <Screen
        hudTitle={resolveShellHudTitle(state, view.node.name, mapNodes, selectedBodyName)}
        systemName={view.node.name}
        credits={credits}
        energy={currentEnergy}
        regenLabel={resolveHudRegenLabel(state.gamePhase)}
        hudStats={resolveHudStats(state, selectedBodyName)}
        tabs={['nav', 'cargo', 'chat', 'log', 'game', 'achievements', 'debug']}
        drawerState={view.drawer.state}
        onDrawerStateChange={view.drawer.onStateChange}
        activeTab={view.drawer.activeTab}
        onActiveTabChange={view.drawer.onActiveTabChange}
        actionDock={actionDock}
        helpText={view.drawer.helpBar.text}
        helpAlert={view.drawer.helpBar.alert}
        drawerData={{
          currentLocationId,
          activeRoute: [...activeRoute],
          currentEnergy,
          maxEnergy,
          // Engine-computed summary (generated-universe edges); NavTab's legacy fallback
          // only knows the static starmap edges and renders 0 hops for generated routes.
          summary: view.summary,
          cargoHold: cargoSlots(cargo),
          contracts: view.contracts.deliveries,
          systemNameOf: view.contracts.nameOf,
          contractAlerts: view.drawer.contractAlerts,
          unreadLogAlerts: view.drawer.unreadLogAlerts,
          discoveredElementIds,
          chat: view.drawer.chat,
          // Log: state-transition entries from the live logStorage mirror (synchronous —
          // no IndexedDB await during render), worded with the run's system and body names.
          logEntries: buildLogEntries(
            debug?.getLogSnapshotSync()?.entries ?? [],
            createLogNames(state.universeNodes, state.universeBodies)
          ),
          game: gameTabProps,
          nodes: mapNodes,
          edges: mapEdges,
          onEditModeNodeTap: view.onEditModeNodeTap,
          onRemoveStopAtIndex: view.onRemoveStopAtIndex,
          onClearRoute: view.onClearRoute,
          routeError: view.routeError,
          onEngageWarp: view.onContinueRoute,
          isCurrentSystemScanned: view.isCurrentSystemScanned,
          onScanSystem: view.onScanSystem,
          probeLaunch: view.probes.launch,
          probeMarkers: view.probes.markers,
          activeTransit: deriveActiveTransitVisual(state),
          debug,
          showWipFeatures,
          onToggleShowWipFeatures,
          achievementsViewModel,
          // Debug tab: credits/energy controls
          credits,
          onSetCredits: handleSetCredits,
          energy: currentEnergy,
          onSetEnergy: handleSetEnergy,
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
  onToggleShowWipFeatures: () => void
): React.ReactNode {
  const shell = (content: React.ReactNode, actionDock?: React.ReactNode) =>
    renderShell(
      state,
      content,
      gameTabCallbacks,
      view,
      mapNodes,
      mapEdges,
      debug,
      showWipFeatures,
      onToggleShowWipFeatures,
      actionDock,
      view.dispatch
    );
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- exhaustive over GamePhase union
  switch (state.gamePhase) {
    case 'STAR_SYSTEM_HUB': {
      const hasSpaceport = view.node.hasSpaceport;
      const selectedBody = view.bodies.find((body) => body.id === view.hubBodyId);
      return shell(
        renderStarSystemHub(state, view),
        <StarSystemActionDock
          hasSpaceport={hasSpaceport}
          routeSummary={view.summary}
          selectedBody={selectedBody}
          selectedBodyParentName={
            view.bodies.find((body) => body.id === selectedBody?.parentBodyId)?.name
          }
          onGoToBody={(body) => {
            view.onHubBodySelect(null);
            view.dispatch({ type: 'SELECT_BODY', payload: { bodyId: body.id } });
          }}
          onOpenSpaceport={
            hasSpaceport
              ? () => view.dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
              : undefined
          }
          onContinueRoute={view.onContinueRoute}
          onOpenStarChart={view.drawer.openStarChart}
          probeLaunch={view.probes.launch}
        />
      );
    }
    case 'SPACEPORT_WELCOME':
      return shell(renderSpaceportWelcome(view), renderSpaceportWelcomeDock(view));
    case 'SPACEPORT_MARKET':
      return renderSpaceportMarket(state, view.dispatch, view.probes, shell);
    case 'SPACEPORT_JOB_BOARD':
      return shell(
        renderSpaceportJobBoard(state, view),
        <SpaceportJobBoardActionDock onLeave={() => view.dispatch({ type: 'LEAVE_JOB_BOARD' })} />
      );
    case 'ORBITING_BODY': {
      const bodyId = state.selectedBodyId ?? '';
      const scanned = state.scannedBodyIds.includes(bodyId);
      const scanComplete = state.scanRemainingSeconds <= 0;
      return shell(
        renderOrbitingBody(state, view.dispatch, bodyById, view.node.name),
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
      const bodyLandingDuration = body?.landingDuration ?? 20;
      const descentComplete = state.descentRemainingSeconds <= 0;
      return shell(
        renderLandingApproach(state, view.dispatch, bodyById),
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
      return shell(
        renderUnsafeRecovery(state, TOTAL_CODEX_ELEMENTS),
        <UnsafeRecoveryScreenActionDock
          onAccept={() => view.dispatch({ type: 'ACCEPT_TOW_RECOVERY' })}
        />
      );
    case 'PIRATE_ENCOUNTER': {
      return shell(
        renderPirateEncounter(state),
        <PirateScreenActionDock
          onEvasiveManeuvers={(comboTier) =>
            view.dispatch({ type: 'EVASIVE_MANEUVERS', payload: { comboTier } })
          }
        />
      );
    }
    case 'PIRATE_LOSS':
      return shell(
        renderPirateLoss(state),
        <PirateLossActionDock
          onContinueTransit={() => view.dispatch({ type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} })}
        />
      );
    case 'CODEX_VICTORY':
      return shell(
        renderVictory(),
        <VictoryActionDock
          showWipFeatures={showWipFeatures}
          onEndlessMode={() => view.dispatch({ type: 'CONTINUE_ENDLESS_MODE' })}
          onInspectCodex={() => {}}
          onNewRun={() => view.dispatch({ type: 'RESET_NEW_RUN' })}
        />
      );
    case 'LANDED_MINING':
      return shell(
        renderLandedMining(state, view.dispatch, bodyById, view.node.name),
        <MiningActionDock
          canAccelerate={state.miningElement !== null}
          onAccelerate={(comboTier) =>
            view.dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })
          }
          onTakeOff={() => view.dispatch({ type: 'TAKE_OFF' })}
        />
      );
    default:
      return shell(null);
  }
}

/** Download a serialized save as a `.json` file (Export Save). */
function downloadSaveFile(json: string): void {
  downloadTextFile('space-idle-save.json', json, 'application/json');
}

function buildGameTabCallbacks(
  dispatch: GameDispatch,
  exportSaveGame: () => string,
  importSave: (json: string) => unknown
): GameTabProps {
  return {
    onViewGuide: () => {},
    onInstallGuide: () => {},
    onForceUpdate: () => {},
    onExportSave: () => downloadSaveFile(exportSaveGame()),
    onImportSave: (json) => {
      void importSave(json);
    },
    onNewRun: () => dispatch({ type: 'RESET_NEW_RUN' }),
  };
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
  if (summary.transitRemainingSeconds === undefined && summary.expiredContracts?.length) {
    return 'Contracts timed out while you were away';
  }
  return 'Transit progress updated';
}

function toWelcomeBackExpired(
  notices: readonly ExpiredContractNotice[] | undefined,
  nameOf: SystemNameResolver
): WelcomeBackExpiredContract[] {
  return (notices ?? []).map((notice) => ({
    id: `${notice.id}@${notice.expiredAtTick}`,
    title: notice.title,
    route: formatRoute(notice, nameOf),
    depositCredits: notice.depositCredits,
    bidCredits: notice.bidCredits,
  }));
}

interface RenderWelcomeBackPanelProps {
  welcomeBack: OfflineResolution;
  acknowledgeWelcomeBack: () => void;
  line1: string;
  expiredContracts: WelcomeBackExpiredContract[];
}

function renderWelcomeBackPanel({
  welcomeBack,
  acknowledgeWelcomeBack,
  line1,
  expiredContracts,
}: RenderWelcomeBackPanelProps): React.ReactNode {
  return (
    <WelcomeBackModal
      open
      onClose={acknowledgeWelcomeBack}
      offlineDurationDHMS={formatElapsedDurationDHMS(welcomeBack.elapsedSeconds)}
      line1={line1}
      expiredContracts={expiredContracts}
    />
  );
}

/** Contract UI model: fog-filtered listings, delivery status, Log alerts and the help-slot warning. */
function useContractsShell(
  state: GameState,
  dispatch: GameDispatch,
  getLogSnapshotSync: () => { entries: readonly LogEntryRecord[] },
  openDrawerTab: DrawerTabId | null
) {
  const nameOf: SystemNameResolver = (systemId) => state.universeNodes[systemId]?.name ?? systemId;
  const activeCount = state.activeContracts.length;
  const contractAlerts = getLogSnapshotSync().entries.flatMap((entry) =>
    formatContractExpiredEntries<ExpiredContractNotice>(entry, (notice) =>
      formatExpiredContractMessage(notice, nameOf, activeCount)
    )
  );
  // Unread = alerts logged since the Log tab was last open (UI-only bookkeeping, set from
  // drawer events — never from an effect). While the Log tab is open nothing is unread.
  const [readAtMs, setReadAtMs] = useState(0);
  const logOpen = openDrawerTab === 'log';
  const unreadLogAlerts = logOpen
    ? 0
    : contractAlerts.filter((alert) => alert.timestamp > readAtMs).length;
  const markAlertsRead = () => {
    if (logOpen) setReadAtMs(Date.now());
  };

  const latest = state.recentExpiredContracts.at(-1);
  const helpAlert: HelpBarAlert | undefined = latest
    ? {
        message: formatExpiredContractMessage(latest, nameOf, activeCount),
        moreCount: state.recentExpiredContracts.length - 1,
        onDismiss: () =>
          dispatch({ type: 'DISMISS_EXPIRED_CONTRACT_NOTICE', payload: { contractId: latest.id } }),
      }
    : undefined;

  const jobIds = state.activeContracts.map((contract) => contract.id).join(',');
  const listings = useMemo(
    () =>
      state.gamePhase === 'SPACEPORT_JOB_BOARD'
        ? getAvailableContractsForPort(state, state.currentLocationId)
        : [],
    // The engine filter reads only these slices; `state` itself changes every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      state.gamePhase,
      state.currentLocationId,
      state.revealedNodeIds,
      state.scannedSystemIds,
      state.probeChartedEdgeIds,
      state.universeEdges,
      jobIds,
    ]
  );
  const routes = useMemo(
    () => getContractRoutes(state, listings),
    // Listings change exactly when the filter's slices do; `state` changes every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listings]
  );
  const contracts: ContractsView = {
    nameOf,
    listings,
    routes,
    deliveries: buildDeliveryItems(state),
    onAccept: (contract) => dispatch({ type: 'ACCEPT_CONTRACT', payload: { contract } }),
    onComplete: (contractId) => dispatch({ type: 'COMPLETE_CONTRACT', payload: { contractId } }),
  };
  return { contracts, contractAlerts, unreadLogAlerts, helpAlert, markAlertsRead };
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
  // Help bar above the action dock (Debug tab toggle); in-memory like showWipFeatures.
  const [showHelpBar, setShowHelpBar] = useState(true);
  // Tick speed multiplier for testing (1x = real-time, higher = fast-forward)
  const [tickSpeedMultiplier] = useState(1);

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

  const systemBodies = useMemo(
    () => state.universeBodies[state.currentLocationId] ?? [],
    [state.universeBodies, state.currentLocationId]
  );
  const bodyById = useMemo(
    () => buildBodyMap(systemBodies, state.scannedBodyIds),
    [systemBodies, state.scannedBodyIds]
  );
  const screenBodies = useMemo(() => Object.values(bodyById), [bodyById]);
  const [hubBodyId, setHubBodyId] = useState<string | null>(null);
  // Fog of war: only the known subgraph reaches the map and pathfinding.
  const { nodes: mapNodes, edges: mapEdges } = useMemo(
    () =>
      buildKnownMapView({
        universeNodes: state.universeNodes,
        universeEdges: state.universeEdges,
        revealedNodeIds: state.revealedNodeIds,
        scannedSystemIds: state.scannedSystemIds,
        probeChartedEdgeIds: state.probeChartedEdgeIds,
        currentLocationId: state.currentLocationId,
      }),
    [
      state.universeNodes,
      state.universeEdges,
      state.revealedNodeIds,
      state.scannedSystemIds,
      state.probeChartedEdgeIds,
      state.currentLocationId,
    ]
  );
  const [routeError, setRouteError] = useState<string | null>(null);
  const [drawerState, setDrawerState] = useState<DrawerState>('collapsed');
  const [drawerTab, setDrawerTab] = useState<DrawerTabId>('nav');
  const { contracts, contractAlerts, unreadLogAlerts, helpAlert, markAlertsRead } =
    useContractsShell(
      state,
      dispatch,
      getLogSnapshotSync,
      drawerState === 'collapsed' ? null : drawerTab
    );
  const nameOf = contracts.nameOf;
  const probes = buildProbesView(state, dispatch);
  const helpBar: HelpBarControl = {
    text: showHelpBar ? resolveHelpText(state) : undefined,
    visible: showHelpBar,
    onToggle: () => setShowHelpBar((current) => !current),
    // Contract expiry costs Credits, so it outranks the (informational) probe report.
    alert: helpAlert ?? toProbeAlert(probes),
  };
  const openStarChart = () => {
    markAlertsRead();
    setDrawerTab('nav');
    setDrawerState('fullscreen');
  };
  const copilot = useCopilotSession(state, dispatch);
  const drawer: DrawerControl = {
    helpBar,
    state: drawerState,
    activeTab: drawerTab,
    onStateChange: (next) => {
      markAlertsRead();
      setDrawerState(next);
    },
    onActiveTabChange: (next) => {
      markAlertsRead();
      setDrawerTab(next);
    },
    openStarChart,
    contractAlerts,
    unreadLogAlerts,
    chat: { ...copilot, onViewOnMap: openStarChart },
  };

  const summary = computeRouteSummary(
    mapNodes,
    mapEdges,
    state.currentLocationId,
    state.activeRoute,
    state.currentEnergy
  );
  const {
    handleEditModeNodeTap,
    handleRemoveStopAtIndex,
    handleEngageWarp,
    handleScanSystem,
    handleClearRoute,
    destinationHasSpaceport,
    node,
  } = useRouteHandlers({
    state,
    dispatch,
    mapNodes,
    _mapEdges: mapEdges,
    setRouteError,
    summary,
  });

  const view: HubView = {
    dispatch,
    drawer,
    contracts,
    probes,
    node,
    bodies: screenBodies,
    hubBodyId,
    onHubBodySelect: setHubBodyId,
    summary,
    onContinueRoute: handleEngageWarp,
    onEditModeNodeTap: handleEditModeNodeTap,
    onRemoveStopAtIndex: handleRemoveStopAtIndex,
    onClearRoute: handleClearRoute,
    routeError,
    isCurrentSystemScanned: state.scannedSystemIds.includes(state.currentLocationId),
    onScanSystem: handleScanSystem,
  };

  const transitView: TransitView = {
    dispatch,
    drawer,
    contracts,
    probes,
    destinationHasSpaceport,
    firstLegDurationSeconds: summary.legs[0]?.durationSeconds ?? 0,
  };

  const gameTabCallbacks = buildGameTabCallbacks(dispatch, exportSaveGame, importSave);

  let content: ReactNode;
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- exhaustive over GamePhase union
  switch (state.gamePhase) {
    case 'INSTALL_GATE':
      content = renderInstallGate(dispatch, showWipFeatures, helpBar, drawer.chat);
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
        () => setShowWipFeatures((current: boolean) => !current)
      );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      {content}
      <PwaUpdatePrompt />
      {welcomeBack
        ? renderWelcomeBackPanel({
            welcomeBack,
            acknowledgeWelcomeBack,
            line1: resolveWelcomeBackLine1(mapNodes, welcomeBack),
            expiredContracts: toWelcomeBackExpired(welcomeBack.summary.expiredContracts, nameOf),
          })
        : null}
    </div>
  );
};
