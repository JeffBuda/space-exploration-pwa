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
import { useCentralizedTick } from '@/hooks/useCentralizedTick';
import { useWallClockMs } from '@/hooks/useWallClockMs';
import { useRouteHandlers } from '@/hooks/useRouteHandlers';
import { useMapSheets } from '@/hooks/useMapSheets';
import { useMapSelection } from '@/hooks/useMapSelection';
import { bodySelection } from '@/lib/mapSelection';
import { useCopilotSession } from '@/hooks/useCopilotSession';
import { useProbeUi } from '@/hooks/useProbeUi';
import { computeRouteSummary, routeAnchorId } from '@/engine/routeEngine';
import { useTransitConfirm as useConfirm } from '@/app/useTransitConfirm';
import { useKnownMapView } from '@/hooks/useKnownMapView';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { DESKTOP_SHEET_QUERY } from '@/lib/sheetDock';
import { resolveNextStrip } from '@/app/nextStrip';
import { suggestedAction } from '@/app/suggestedAction';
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
  readonly showMap: () => void;
  readonly botEditor: DrawerControl['botEditor'];
  readonly probeUi: DrawerControl['probeUi'];
}

/** The drawer control the shell hands to the screens: tabs, help bar, chat and contract alerts. */
function buildDrawerControl(args: DrawerArgs): DrawerControl {
  const { copilot, showMap } = args;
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
    showMap,
    contractAlerts: args.contractAlerts,
    onDismissContractAlert: args.onDismissContractAlert,
    unreadLogAlerts: args.unreadLogAlerts,
    chat: copilot,
    botEditor: args.botEditor,
    probeUi: args.probeUi,
  };
}

// ── Root shell router ────────────────────────────────────────────────────────

export const App = () => {
  useKeyboardTracker();
  useViewportGapRecovery();
  // Warm the Developer menu and minigame chunks at idle for a fresh device.
  useEffect(() => scheduleDemoChunkPreload(), []);
  const {
    state,
    dispatch,
    hydrated,
    welcomeBack,
    acknowledgeWelcomeBack,
    exportSave: exportSaveGame,
    importSave,
    getLogSnapshotSync,
    copyLogs,
    copyError,
  } = usePersistentGame();
  const nowMs = useWallClockMs();
  // Desktop: a click on a distant known star charts the whole lane path to it.
  const isDesktop = useMediaQuery(DESKTOP_SHEET_QUERY);
  // Tutorial help waits for the saved run and for any welcome-back notice to be dismissed.
  const tutorialReady = hydrated && welcomeBack === null;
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
  const selection = useMapSelection(state.gamePhase);
  const selectHubBody = (bodyId: string) =>
    selection.select(bodySelection(state.currentLocationId, bodyId));
  const [dockElement, setDockElement] = useState<HTMLElement | null>(null);
  const { nodes: mapNodes, edges: mapEdges } = useKnownMapView(state);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [drawerState, setDrawerState] = useState<DrawerState>('collapsed');
  const [drawerTab, setDrawerTab] = useState<DrawerTabId>('cargo');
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
  const [editingBotId, setEditingBotId] = useState<string | null>(null);
  const botEditor: DrawerControl['botEditor'] = {
    botId: editingBotId,
    onChange: setEditingBotId,
    open: (botId) => {
      setEditingBotId(botId);
      openPanel('hackedBots');
    },
  };
  const sheets = useMapSheets(state.gamePhase);
  const showMap = () => {
    setDrawerState('collapsed');
    sheets.onMinimizedChange(true);
  };
  const probeUi = useProbeUi(state, mapNodes, showMap);
  const stripHandlers = { dispatch, openPanel, showMap, selectHubBody };
  const helpBar: HelpBarControl = {
    nextStrip: showHelpBar ? resolveNextStrip(state, stripHandlers) : undefined,
    visible: showHelpBar,
    onToggle: () => setShowHelpBar((current) => !current),
    // Contract expiry costs Credits, so it outranks the (informational) probe report.
    alert: helpAlert ?? toProbeAlert(probes),
  };
  const copilot = useCopilotSession(state, dispatch, {
    onOpenPyBotTab: () => openPanel('pybot'),
    onImportSave: importSave,
  });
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
    showMap,
    botEditor,
    probeUi,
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
    autoRoute: isDesktop,
  });

  const { requestEngageWarp, transitConfirmModal } = useConfirm(state, summary, handleEngageWarp);

  const view: HubView = {
    dispatch,
    drawer,
    contracts,
    probes,
    node,
    bodies: screenBodies,
    selection,
    sheets,
    dockSlot: { element: dockElement, attach: setDockElement },
    summary,
    onContinueRoute: requestEngageWarp,
    onEditModeNodeTap: handleEditModeNodeTap,
    onRemoveStopAtIndex: handleRemoveStopAtIndex,
    onClearRoute: handleClearRoute,
    onSaveCourse: handleSaveCourse,
    routeError,
    isCurrentSystemScanned: state.scannedSystemIds.includes(state.currentLocationId),
    onScanSystem: handleScanSystem,
    tutorialReady,
    nextAction: isDesktop ? suggestedAction(state, helpBar.nextStrip, dispatch) : undefined,
  };

  const transitView: TransitView = { ...view, destinationHasSpaceport, nowMs };

  const gameTabCallbacks = buildGameTabCallbacks(dispatch, exportSaveGame, importSave);

  let content: ReactNode;
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- exhaustive over GamePhase union
  switch (state.gamePhase) {
    case 'INSTALL_GATE':
      content = renderInstallGate(state, dispatch, helpBar, drawer.chat, tutorialReady);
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
          })
        : null}
      {welcomeBack ? null : renderDiscoveryReveal(state, dispatch, () => openPanel('achievements'))}
      {transitConfirmModal}
    </div>
  );
};
