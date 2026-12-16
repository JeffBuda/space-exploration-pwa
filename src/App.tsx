import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { useKeyboardTracker } from '@/hooks/useKeyboardTracker';
import { useViewportGapRecovery } from '@/hooks/useViewportGapRecovery';
import { useViewportDiagnostics } from '@/hooks/useViewportDiagnostics';
import { useCentralizedTick } from '@/hooks/useCentralizedTick';
import { useAutoBotDriver } from '@/hooks/useAutoBotDriver';
import { useWallClockMs } from '@/hooks/useWallClockMs';
import { useRouteHandlers } from '@/hooks/useRouteHandlers';
import { useCopilotSession } from '@/hooks/useCopilotSession';
import { computeRouteSummary, routeAnchorId } from '@/engine/routeEngine';
import { useTransitConfirm as useConfirm } from '@/app/useTransitConfirm';
import { buildKnownMapView } from '@/lib/knownMap';
import { destinationHandler, resolveAwayNextStrip, resolveNextStrip } from '@/app/nextStrip';
import { type DrawerTabId } from '@/components/layout/Screen';
import { PwaUpdatePrompt } from '@/components/layout/PwaUpdateBanner';
import { usePersistentGame } from '@/hooks/usePersistentGame';
import type { DrawerState } from '@/components/layout/BottomDrawer';
import { buildProbesView } from '@/lib/probeView';
import {
  type HelpBarControl,
  type DrawerControl,
  type HubView,
  type TransitView,
} from '@/app/shellTypes';
import { buildBodyMap, toProbeAlert, buildGameTabCallbacks } from '@/app/viewModels';
import { renderInstallGate, renderStarTravel, renderShellScreen } from '@/app/renderScreens';
import { renderWelcomeBackPanel } from '@/app/renderWelcomeBack';
import { renderDiscoveryReveal } from '@/app/renderDiscoveryReveal';
import { useContractsShell } from '@/app/useContractsShell';
import { scheduleDemoChunkPreload } from '@/app/preloadDemoChunks';

interface DrawerArgs {
  readonly helpBar: HelpBarControl;
  readonly drawerState: DrawerState;
  readonly drawerTab: DrawerTabId;
  readonly copilot: ReturnType<typeof useCopilotSession>;
  readonly contractAlerts: ReturnType<typeof useContractsShell>['contractAlerts'];
  readonly onDismissContractAlert: ReturnType<typeof useContractsShell>['onDismissContractAlert'];
  readonly unreadLogAlerts: number;
  readonly markAlertsRead: () => void;
  readonly setDrawerState: Dispatch<SetStateAction<DrawerState>>;
  readonly setDrawerTab: Dispatch<SetStateAction<DrawerTabId>>;
  readonly openStarChart: () => void;
}

/** The drawer control the shell hands to the screens: tabs, help bar, chat and contract alerts. */
function buildDrawerControl(args: DrawerArgs): DrawerControl {
  const { copilot, openStarChart } = args;
  return {
    helpBar: args.helpBar,
    state: args.drawerState,
    activeTab: args.drawerTab,
    onStateChange: (next) => {
      args.markAlertsRead();
      args.setDrawerState(next);
    },
    onActiveTabChange: (next) => {
      args.markAlertsRead();
      args.setDrawerTab(next);
    },
    openStarChart,
    contractAlerts: args.contractAlerts,
    onDismissContractAlert: args.onDismissContractAlert,
    unreadLogAlerts: args.unreadLogAlerts,
    chat: { ...copilot, onViewOnMap: openStarChart },
  };
}

// ── Root shell router ────────────────────────────────────────────────────────

export const App = () => {
  useKeyboardTracker();
  useViewportGapRecovery();
  // Warm the Developer menu and minigame chunks at idle for a fresh device.
  useEffect(() => scheduleDemoChunkPreload(), []);
  useViewportDiagnostics();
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
  const nowMs = useWallClockMs();
  const [showWipFeatures, setShowWipFeatures] = useState(false);
  // Help bar above the action dock (Debug tab toggle); in-memory like showWipFeatures.
  const [showHelpBar, setShowHelpBar] = useState(true);
  // Tick speed multiplier for testing (1x = real-time, higher = fast-forward)
  const [tickSpeedMultiplier] = useState(1);

  // Single RAF-driven clock; all timed progression flows through TICK into the pure reducer.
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
  const {
    contracts,
    contractAlerts,
    onDismissContractAlert,
    unreadLogAlerts,
    helpAlert,
    markAlertsRead,
  } = useContractsShell(
    state,
    dispatch,
    getLogSnapshotSync,
    drawerState === 'collapsed' ? null : drawerTab
  );
  const probes = buildProbesView(state, dispatch);
  const openPanel = (panel: DrawerTabId) => {
    markAlertsRead();
    setDrawerTab(panel);
    setDrawerState('fullscreen');
  };
  const stripHandlers = { dispatch, openPanel, selectHubBody: setHubBodyId };
  const helpBar: HelpBarControl = {
    nextStrip: showHelpBar ? resolveNextStrip(state, stripHandlers) : undefined,
    visible: showHelpBar,
    onToggle: () => setShowHelpBar((current) => !current),
    // Contract expiry costs Credits, so it outranks the (informational) probe report.
    alert: helpAlert ?? toProbeAlert(probes),
  };
  const openStarChart = () => openPanel('nav');
  const copilot = useCopilotSession(state, dispatch);
  const drawer = buildDrawerControl({
    helpBar,
    drawerState,
    drawerTab,
    copilot,
    contractAlerts,
    onDismissContractAlert,
    unreadLogAlerts,
    markAlertsRead,
    setDrawerState,
    setDrawerTab,
    openStarChart,
  });

  const summary = computeRouteSummary(
    mapNodes,
    mapEdges,
    routeAnchorId(state),
    state.activeRoute,
    state.currentEnergy
  );
  const {
    handleEditModeNodeTap,
    handleRemoveStopAtIndex,
    handleEngageWarp,
    handleScanSystem,
    handleClearRoute,
    handleSaveCourse,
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

  const { requestEngageWarp, transitConfirmModal } = useConfirm(state, summary, handleEngageWarp);
  useAutoBotDriver({
    state,
    dispatch,
    overlayOpen: welcomeBack !== null || transitConfirmModal !== null,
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
    onContinueRoute: requestEngageWarp,
    onEditModeNodeTap: handleEditModeNodeTap,
    onGoToDestination: destinationHandler(state, stripHandlers),
    onRemoveStopAtIndex: handleRemoveStopAtIndex,
    onClearRoute: handleClearRoute,
    onSaveCourse: handleSaveCourse,
    routeError,
    isCurrentSystemScanned: state.scannedSystemIds.includes(state.currentLocationId),
    onScanSystem: handleScanSystem,
  };

  const transitView: TransitView = { ...view, destinationHasSpaceport, nowMs };

  const gameTabCallbacks = buildGameTabCallbacks(dispatch, exportSaveGame, importSave);

  let content: ReactNode;
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- exhaustive over GamePhase union
  switch (state.gamePhase) {
    case 'INSTALL_GATE':
      content = renderInstallGate(state, dispatch, helpBar, drawer.chat);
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
            nameOf: contracts.nameOf,
            strip: resolveAwayNextStrip(state, stripHandlers),
          })
        : null}
      {welcomeBack ? null : renderDiscoveryReveal(state, dispatch, () => openPanel('achievements'))}
      {transitConfirmModal}
    </div>
  );
};
