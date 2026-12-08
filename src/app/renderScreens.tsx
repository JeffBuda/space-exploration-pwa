import { lookup } from '@/lib/records';
import { noop } from '@/lib/noop';
import type { GameState } from '@/engine/gameStateMachine';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { type CelestialBody } from '@/lib/game';
import { InstallScreen, InstallActionDock } from '@/components/screens/InstallScreen';
import { StarTravelScreen, StarTravelActionDock } from '@/components/screens/StarTravelScreen';
import { PirateScreenActionDock } from '@/components/screens/PirateScreen';
import { PirateLossActionDock } from '@/components/screens/PirateLossScreen';
import { VictoryActionDock } from '@/components/screens/VictoryScreen';
import { Screen } from '@/components/layout/Screen';
import { StarSystemActionDock } from '@/components/screens/StarSystemActionDock';
import { OrbitingActionDock } from '@/components/screens/OrbitingScreen';
import { LandingApproachActionDock } from '@/components/screens/LandingScreen';
import { MiningActionDock } from '@/components/screens/MiningScreen';
import { SpaceportActionDock } from '@/components/screens/SpaceportWelcomeScreen';
import { SpaceportMarketActionDock } from '@/components/screens/SpaceportMarketScreen';
import { UnsafeRecoveryScreenActionDock } from '@/components/screens/UnsafeRecoveryScreen';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';
import { SpaceportJobBoardActionDock } from '@/components/contracts/SpaceportJobBoardScreen';
import type { BottomDrawerTabData } from '@/components/layout/BottomDrawer';
import type { ChatTabProps } from '@/components/layout/drawer/ChatTab';
import { type HelpBarControl, type HubView, type TransitView } from '@/app/shellTypes';
import { buildGameTabCallbacks } from '@/app/viewModels';
import {
  renderPirateEncounter,
  renderPirateLoss,
  renderVictory,
  renderStarSystemHub,
  renderSpaceportWelcome,
  renderSpaceportJobBoard,
  renderSpaceportMarket,
  renderOrbitingBody,
  renderLandingApproach,
  renderUnsafeRecovery,
  renderLandedMining,
} from '@/app/renderPhases';
import { renderShell } from '@/app/renderShell';

export function renderInstallGate(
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

export function renderStarTravel(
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
  const destinationHasSpaceport = Boolean(lookup(state.universeNodes, hop.toNodeId)?.hasSpaceport);
  const fromName = lookup(state.universeNodes, hop.fromNodeId)?.name ?? hop.fromNodeId;
  const toName = lookup(state.universeNodes, hop.toNodeId)?.name ?? hop.toNodeId;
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
    onHubBodySelect: noop,
    summary: {
      legs: [],
      totalDistanceLY: 0,
      totalEnergyCost: 0,
      totalDurationSeconds: 0,
      canAfford: true,
      energyShortfall: 0,
    },
    onContinueRoute: noop,
    onEditModeNodeTap: noop,
    onRemoveStopAtIndex: noop,
    onClearRoute: noop,
    routeError: null,
    isCurrentSystemScanned: true,
    onScanSystem: noop,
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

export function renderShellScreen(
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
        />
      );
    }
    case 'SPACEPORT_WELCOME':
      return shell(
        renderSpaceportWelcome(state, view),
        <SpaceportActionDock
          routeSummary={view.summary}
          deliveries={view.contracts.deliveries}
          onEnterMarket={() => view.dispatch({ type: 'ENTER_MARKET' })}
          onUndock={() => view.dispatch({ type: 'UNDOCK_TO_ORBIT' })}
          onContinueRoute={view.onContinueRoute}
          onOpenStarMap={view.drawer.openStarChart}
          onOpenJobBoard={() => view.dispatch({ type: 'ENTER_JOB_BOARD' })}
        />
      );
    case 'SPACEPORT_MARKET':
      return shell(
        renderSpaceportMarket(state, view.dispatch, mapNodes, view.probes),
        <SpaceportMarketActionDock onLeaveMarket={() => view.dispatch({ type: 'LEAVE_MARKET' })} />
      );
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
      const body = lookup(bodyById, bodyId);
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
          onInspectCodex={noop}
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
