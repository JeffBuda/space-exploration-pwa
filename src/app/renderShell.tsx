import { piratedLaneIds } from './laneIntelView';
import { buildMapNodeTags } from './mapNodeView';
import { buildStarMapDetail } from './mapDetailView';
import { canEngageWarp } from '@/engine/actionRules';
import { buildRouteSheetView } from './routeSheetView';
import type { GameState } from '@/engine/gameStateMachine';
import { deriveActiveTransitVisual, routeAnchorId } from '@/engine/routeEngine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { Screen } from '@/components/layout/Screen';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';
import { createLogNames } from '@/components/layout/drawer/logFormat';
import type { BottomDrawerTabData } from '@/components/layout/BottomDrawer';
import { resolveHudStats } from '@/lib/hudStats';
import { selectAchievementsViewModel, toMilestoneSnapshot } from '@/lib/achievements';
import { type HubView } from '@/app/shellTypes';
import { buildHintSources, buildWhereNext, hintedElementIds } from '@/app/codexView';
import { minigameLogOf } from '@/game/minigamePresentation';
import { minigameDebugProps } from '@/app/minigameDebug';
import { buildLogEntries, cargoSlots, resolveShellHudTitle } from '@/app/viewModels';
import { screenTutorial } from '@/app/tutorialView';
import { resolveScreenHelp } from '@/lib/screenHelpContent';
import { autobotPillView } from '@/lib/autobotView';
import { AUTOBOT_PLAYER_CONTROLS } from '@/engine/autobotCharter';
import { buildActiveLoanViews } from '@/app/bankView';
import { buildFinancialsView } from '@/app/financialsView';

export function renderShell(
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
    seed: state.originalSeed,
    showHelpBar: view.drawer.helpBar.visible,
    onToggleShowHelpBar: view.drawer.helpBar.onToggle,
    tutorialEnabled: state.tutorial.enabled,
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <Screen
        hideDrawer={state.gamePhase === 'END_GAME'}
        hudTitle={resolveShellHudTitle(state, view.node.name, mapNodes, selectedBodyName)}
        screenHelp={resolveScreenHelp({
          phase: state.gamePhase,
          endGameOutcome: state.endGameOutcome?.outcome ?? null,
          minigameKind: state.minigames.active?.kind ?? null,
        })}
        tutorial={screenTutorial(state, dispatch, view.tutorialReady)}
        systemName={view.node.name}
        credits={credits}
        energy={currentEnergy}
        hudStats={resolveHudStats(state, selectedBodyName)}
        tabs={[
          'nav',
          'cargo',
          'chat',
          'log',
          'financials',
          'loans',
          'game',
          'achievements',
          'debug',
        ]}
        drawerState={view.drawer.state}
        onDrawerStateChange={view.drawer.onStateChange}
        activeTab={view.drawer.activeTab}
        onActiveTabChange={view.drawer.onActiveTabChange}
        actionDock={actionDock}
        nextStrip={view.drawer.helpBar.nextStrip}
        helpAlert={view.drawer.helpBar.alert}
        drawerData={{
          currentLocationId,
          routeAnchorId: routeAnchorId(state),
          activeRoute: [...activeRoute],
          currentEnergy,
          maxEnergy,
          // Engine-computed summary (generated-universe edges); NavTab's legacy fallback
          // only knows the static starmap edges and renders 0 hops for generated routes.
          summary: view.summary,
          cargoHold: cargoSlots(cargo),
          // The Job Board screen already lists them, so the Cargo tab omits the duplicate.
          contracts:
            state.gamePhase === 'SPACEPORT_JOB_BOARD' ? undefined : view.contracts.deliveries,
          systemNameOf: view.contracts.nameOf,
          contractAlerts: view.drawer.contractAlerts,
          onDismissContractAlert: view.drawer.onDismissContractAlert,
          unreadLogAlerts: view.drawer.unreadLogAlerts,
          financials: buildFinancialsView(state),
          // Loans tab (Comms ▸ Loans, after Financials): active loans and the payoff handler.
          loans: {
            loans: buildActiveLoanViews(state),
            onPayoffLoan: (loanId) => dispatch?.({ type: 'PAYOFF_LOAN', payload: { loanId } }),
          },
          financialLedger: state.financialLedger,
          financialAlerts: state.financialAlerts,
          onDismissFinancialAlert: (alertId) =>
            dispatch?.({ type: 'DISMISS_FINANCIAL_ALERT', payload: { alertId } }),
          discoveredElementIds,
          hintedElementIds: hintedElementIds(state),
          hintSources: buildHintSources(state),
          whereNext: buildWhereNext(state),
          onGoToDestination: view.onGoToDestination,
          chat: view.drawer.chat,
          // Log: state-transition entries from the live logStorage mirror (synchronous —
          // no IndexedDB await during render), worded with the run's system and body names.
          logEntries: buildLogEntries(
            debug?.getLogSnapshotSync().entries ?? [],
            createLogNames(state.universeNodes, state.universeBodies, minigameLogOf)
          ),
          game: gameTabProps,
          nodes: mapNodes,
          edges: mapEdges,
          piratedEdgeIds: piratedLaneIds(state, mapEdges),
          nodeTags: buildMapNodeTags(state, mapNodes),
          mapDetail: buildStarMapDetail(state),
          routeSheet: buildRouteSheetView(state, view.summary),
          onEditModeNodeTap: view.onEditModeNodeTap,
          onRemoveStopAtIndex: view.onRemoveStopAtIndex,
          onClearRoute: view.onClearRoute,
          onSaveCourse: view.onSaveCourse,
          warpAvailable: canEngageWarp(state.gamePhase),
          routeError: view.routeError,
          onEngageWarp: view.onContinueRoute,
          isCurrentSystemScanned: view.isCurrentSystemScanned,
          onScanSystem: view.onScanSystem,
          probeLaunch: view.probes.launch,
          probeMarkers: view.probes.markers,
          activeTransit: deriveActiveTransitVisual(state),
          autobot: {
            view: autobotPillView(state),
            onAction: (control) =>
              dispatch?.({ type: 'SET_AUTOBOT_MODE', payload: AUTOBOT_PLAYER_CONTROLS[control] }),
          },
          debug,
          showWipFeatures,
          onToggleShowWipFeatures,
          achievementsViewModel,
          // Debug tab: credits/energy controls
          credits,
          onSetCredits: handleSetCredits,
          energy: currentEnergy,
          onSetEnergy: handleSetEnergy,
          bankruptcyCreditLimit: state.bankruptcyCreditLimit,
          onSetBankruptcyCreditLimit: (limitCredits) =>
            dispatch?.({ type: 'DEBUG_SET_BANKRUPTCY_LIMIT', payload: { limitCredits } }),
          minigameDebug: minigameDebugProps(state, dispatch),
        }}
      >
        {children}
      </Screen>
    </div>
  );
}
