import type { GameState } from '@/engine/gameStateMachine';
import type { StarNode } from '@/engine/mapTypes';
import { colonyStatusView } from '@/engine/colony';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { Screen } from '@/components/layout/Screen';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';
import { createLogNames } from '@/components/layout/drawer/logFormat';
import type { BottomDrawerTabData } from '@/components/layout/BottomDrawer';
import { resolveHudStats } from '@/lib/hudStats';
import { selectAchievementsViewModel, toMilestoneSnapshot } from '@/lib/achievements';
import { type HubView } from '@/app/shellTypes';
import { minigameLogOf } from '@/game/minigamePresentation';
import { minigameDebugProps } from '@/app/minigameDebug';
import { buildLogEntries, cargoSlots, resolveShellHudTitle } from '@/app/viewModels';
import { screenTutorial } from '@/app/tutorialView';
import { resolveScreenHelp } from '@/lib/screenHelpContent';
import { buildActiveLoanViews } from '@/app/bankView';
import { buildFinancialsView } from '@/app/financialsView';
import { checkFreighterScript } from '@/lib/pybotFreighterCheck';
import { locateHackBots } from '@/engine/hackBotFleet';
import { hackBotPlaceLabel } from '@/lib/hackBotView';
import { buildProbesTabView } from '@/lib/probeFleetView';
import { formatProbeHoldSummary, probeNameResolver } from '@/lib/probeView';
import type { DrawerTabId } from '@/lib/featureFlags';
import { buildPyBotTabProps } from './pybotTabProps';
import { buildAutopylotHud } from './autopylotHud';

export function renderShell(
  state: GameState,
  children: React.ReactNode,
  gameTabCallbacks: GameTabProps,
  view: HubView,
  mapNodes: Record<string, StarNode>,
  debug: BottomDrawerTabData['debug'],
  showWipFeatures: boolean,
  onToggleShowWipFeatures: () => void,
  actionDock?: React.ReactNode,
  dispatch?: GameDispatch
): React.ReactNode {
  const { credits, currentEnergy, cargo, discoveredElementIds, maxEnergy } = state;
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

  const tabs: DrawerTabId[] = [
    'cargo',
    'chat',
    'probes',
    'pybot',
    'log',
    'financials',
    'loans',
    'notes',
    'hackedBots',
    'game',
    'starbotOptions',
    'achievements',
    'debug',
  ];
  const pybotTabProps = buildPyBotTabProps(state, dispatch);
  const openPyBotTab = () => {
    view.drawer.onActiveTabChange('pybot');
    view.drawer.onStateChange('fullscreen');
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <Screen
        hideDrawer={state.gamePhase === 'END_GAME'}
        autopylot={buildAutopylotHud(state, dispatch, openPyBotTab)}
        hudTitle={resolveShellHudTitle(state, view.node.name, mapNodes, selectedBodyName)}
        screenHelp={resolveScreenHelp({
          phase: state.gamePhase,
          endGameOutcome: state.endGameOutcome?.outcome ?? null,
          minigameKind: state.minigames.active?.kind ?? null,
          colony: colonyStatusView(state, state.selectedBodyId ?? '').kind,
        })}
        tutorial={screenTutorial(state, dispatch, view.tutorialReady)}
        systemName={view.node.name}
        credits={credits}
        energy={currentEnergy}
        hudStats={resolveHudStats(state, selectedBodyName)}
        tabs={tabs}
        drawerState={view.drawer.state}
        onDrawerStateChange={view.drawer.onStateChange}
        activeTab={view.drawer.activeTab}
        onActiveTabChange={view.drawer.onActiveTabChange}
        actionDock={actionDock}
        nextStrip={view.drawer.helpBar.nextStrip}
        helpAlert={view.drawer.helpBar.alert}
        drawerData={{
          maxEnergy,
          cargoHold: cargoSlots(cargo),
          // The Job Board screen already lists them, so the Cargo tab omits the duplicate.
          contracts:
            state.gamePhase === 'SPACEPORT_JOB_BOARD' ? undefined : view.contracts.deliveries,
          systemNameOf: view.contracts.nameOf,
          contractFocus: view.contracts.focus,
          onCompleteContract: view.contracts.onComplete,
          probeSummary: formatProbeHoldSummary(
            view.probes.launch.owned,
            view.probes.launch.activeCount
          ),
          probes: buildProbesTabView(state, view.probes.launch, view.drawer.probeUi),
          contractAlerts: view.drawer.contractAlerts,
          onDismissContractAlert: view.drawer.onDismissContractAlert,
          unreadLogAlerts: view.drawer.unreadLogAlerts,
          financials: buildFinancialsView(state),
          // Loans tab (Comms ▸ Loans, after Financials): active loans and the payoff handler.
          loans: {
            loans: buildActiveLoanViews(state),
            onPayoffLoan: (loanId) => dispatch?.({ type: 'PAYOFF_LOAN', payload: { loanId } }),
          },
          // Comms ▸ Notes and Hacked Bots: saved notes, and the bots with their editor actions.
          notes: {
            notes: state.notesDocs ?? [],
            onCreateNote: (title, body) =>
              dispatch?.({ type: 'NOTE_CREATE', payload: { title, body } }),
            onUpdateNote: (id, patch) =>
              dispatch?.({ type: 'NOTE_UPDATE', payload: { id, patch } }),
            onDeleteNote: (id) => dispatch?.({ type: 'NOTE_DELETE', payload: { id } }),
          },
          hackedBots: {
            bots: locateHackBots(state),
            placeLabel: (nodeId) => hackBotPlaceLabel(state, nodeId),
            checkScript: checkFreighterScript,
            onSetSettlement: (botId, settlement) =>
              dispatch?.({ type: 'HACK_BOT_SET_SETTLEMENT', payload: { botId, settlement } }),
            onPause: (botId) => dispatch?.({ type: 'HACK_BOT_PAUSE', payload: { botId } }),
            onResume: (botId) => dispatch?.({ type: 'HACK_BOT_RESUME', payload: { botId } }),
            editingId: view.drawer.botEditor.botId,
            onEditingIdChange: view.drawer.botEditor.onChange,
            onArmScript: (botId, source, isRestoredDefault) =>
              dispatch?.({ type: 'HACK_BOT_ARM', payload: { botId, source, isRestoredDefault } }),
            onCopyToNote: (botId, currentEditorSource) =>
              dispatch?.({
                type: 'HACK_BOT_COPY_TO_NOTE',
                payload: { botId, currentEditorSource },
              }),
          },
          financialLedger: state.financialLedger,
          financialAlerts: state.financialAlerts,
          onDismissFinancialAlert: (alertId) =>
            dispatch?.({ type: 'DISMISS_FINANCIAL_ALERT', payload: { alertId } }),
          discoveredElementIds,
          chat: view.drawer.chat,
          pybot: pybotTabProps,
          // Log: state-transition entries from the live logStorage mirror (synchronous —
          // no IndexedDB await during render), worded with the run's system and body names.
          logEntries: buildLogEntries(
            debug?.getLogSnapshotSync().entries ?? [],
            createLogNames(
              state.universeNodes,
              state.universeBodies,
              minigameLogOf,
              probeNameResolver(state)
            )
          ),
          game: gameTabProps,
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
