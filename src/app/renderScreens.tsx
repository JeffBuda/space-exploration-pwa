import { lookup } from '@/lib/records';
import { canEstablishColony } from '@/engine/colony';
import { buildWarpView } from '@/app/warpView';
import { buildTransitMapView } from '@/app/transitMapView';
import { TransitMap } from '@/components/map/TransitMap';
import { noop } from '@/lib/noop';
import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { type CelestialBody } from '@/lib/game';
import {
  MissionBriefScreen,
  MissionBriefActionDock,
} from '@/components/screens/MissionBriefScreen';
import { StarTravelScreen, StarTravelActionDock } from '@/components/screens/StarTravelScreen';
import { PirateLossActionDock } from '@/components/screens/PirateLossScreen';
import { EndGameActionDock } from '@/components/screens/EndGameScreen';
import { Screen } from '@/components/layout/Screen';
import { FullscreenStage } from '@/components/layout/FullscreenStage';
import { StarSystemActionDock } from '@/components/screens/StarSystemActionDock';
import { OrbitingActionDock } from '@/components/screens/OrbitingScreen';
import { MiningActionDock } from '@/components/screens/MiningScreen';
import { SpaceportMarketActionDock } from '@/components/screens/SpaceportMarketScreen';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';
import { SpaceportJobBoardActionDock } from '@/components/contracts/SpaceportJobBoardScreen';
import { SpaceportBankActionDock } from '@/components/screens/SpaceportBankScreen';
import type { BottomDrawerTabData } from '@/components/layout/BottomDrawer';
import type { ChatTabProps } from '@/components/layout/drawer/ChatTab';
import { type HelpBarControl, type HubView, type TransitView } from '@/app/shellTypes';
import { buildGameTabCallbacks } from '@/app/viewModels';
import { screenTutorial } from '@/app/tutorialView';
import { resolveScreenHelp } from '@/lib/screenHelpContent';
import {
  renderMinigameStageShell,
  renderPirateLoss,
  renderEndGame,
  renderStarSystemHub,
  renderSpaceportWelcome,
  renderSpaceportWelcomeDock,
  renderSpaceportJobBoard,
  renderSpaceportBank,
  renderSpaceportMarket,
  renderOrbitingBody,
  renderLandedMining,
} from '@/app/renderPhases';
import { renderShell } from '@/app/renderShell';
import { minigameDebugProps } from '@/app/minigameDebug';

function orbitingBodyDock(
  state: GameState,
  view: HubView,
  bodyById: Record<string, CelestialBody>
): React.ReactNode {
  const bodyId = state.selectedBodyId ?? '';
  const establishing = state.colonyEstablishment?.bodyId === bodyId;
  return (
    <OrbitingActionDock
      isScanned={state.scannedBodyIds.includes(bodyId)}
      bodyName={lookup(bodyById, bodyId)?.name ?? bodyId}
      establishing={establishing}
      canEstablishColony={canEstablishColony(state, bodyId)}
      onEstablishColony={() => view.dispatch({ type: 'ESTABLISH_COLONY', payload: { bodyId } })}
      onScanBody={() => view.dispatch({ type: 'START_OR_ADVANCE_SCAN', payload: { bodyId } })}
      onApproachLanding={() => view.dispatch({ type: 'APPROACH_LANDING' })}
      onBackToSystem={() => view.dispatch({ type: 'BACK_TO_SYSTEM' })}
    />
  );
}

export function renderInstallGate(
  state: GameState,
  dispatch: GameDispatch,
  helpBar: HelpBarControl,
  chat: ChatTabProps,
  tutorialReady: boolean
) {
  const gameTabCallbacks = buildGameTabCallbacks(
    dispatch,
    () => '{}',
    () => false
  );
  const gameTabProps: GameTabProps = {
    ...gameTabCallbacks,
    seed: state.originalSeed,
    showHelpBar: helpBar.visible,
    onToggleShowHelpBar: helpBar.onToggle,
    tutorialEnabled: state.tutorial.enabled,
  };
  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <Screen
        chrome="hud-hidden"
        hudTitle="Home Screen Setup"
        screenHelp={resolveScreenHelp({ phase: state.gamePhase })}
        tutorial={screenTutorial(state, dispatch, tutorialReady)}
        tabs={['nav', 'cargo', 'chat', 'log', 'game', 'debug']}
        actionDock={
          <MissionBriefActionDock
            onBegin={() =>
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
          // A fresh device can demo a minigame straight from the brief: a practice
          // run from here returns to the brief on acknowledgement, applying nothing.
          minigameDebug: minigameDebugProps(state, dispatch),
          credits: state.credits,
          onSetCredits: (credits) => dispatch({ type: 'DEBUG_SET_CREDITS', payload: { credits } }),
          energy: state.currentEnergy,
          maxEnergy: state.maxEnergy,
          onSetEnergy: (energy) => dispatch({ type: 'DEBUG_SET_ENERGY', payload: { energy } }),
        }}
      >
        <MissionBriefScreen />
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
  const warp = buildWarpView(state, view.nowMs, hop.totalSeconds ?? hop.remainingSeconds);
  const shellView: HubView = {
    dispatch: view.dispatch,
    drawer: view.drawer,
    contracts: view.contracts,
    probes: view.probes,
    node: transitNode,
    bodies: [],
    hubBodyId: null,
    onHubBodySelect: noop,
    summary: view.summary,
    onContinueRoute: noop,
    onGoToDestination: noop,
    onEditModeNodeTap: view.onEditModeNodeTap,
    onRemoveStopAtIndex: view.onRemoveStopAtIndex,
    onClearRoute: view.onClearRoute,
    onSaveCourse: view.onSaveCourse,
    routeError: view.routeError,
    isCurrentSystemScanned: true,
    onScanSystem: noop,
    tutorialReady: view.tutorialReady,
  };
  return renderShell(
    state,
    <StarTravelScreen
      fromName={fromName}
      toName={toName}
      energyCost={hop.energyCost}
      legsRemaining={state.activeRoute.length}
      arrivesIn={warp.arrivesIn}
      arrivalClock={warp.arrivalClock}
      progress={warp.progress}
      waitCards={warp.waitCards}
      map={<TransitMap {...buildTransitMapView(state, mapNodes, mapEdges)} />}
    />,
    gameTabCallbacks,
    shellView,
    mapNodes,
    mapEdges,
    debug,
    showWipFeatures,
    onToggleShowWipFeatures,
    <StarTravelActionDock
      onTimeSkip={(comboTier) =>
        view.dispatch({
          type: 'TIME_SKIP_CLICK',
          payload: { comboTier, destinationHasSpaceport },
        })
      }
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
            // The hub card's "Scan <body>" is the player's yes: it starts the scan
            // minigame at once. A scanned body's "Go to" only orbits it.
            view.dispatch(
              state.scannedBodyIds.includes(body.id)
                ? { type: 'SELECT_BODY', payload: { bodyId: body.id } }
                : { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: body.id } }
            );
          }}
          onOpenSpaceport={
            hasSpaceport
              ? () => view.dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
              : undefined
          }
          onContinueRoute={view.onContinueRoute}
          needsScan={!view.isCurrentSystemScanned}
          onScanSystem={view.onScanSystem}
          currentEnergy={state.currentEnergy}
          onOpenStarChart={view.drawer.openStarChart}
          probeLaunch={view.probes.launch}
        />
      );
    }
    case 'SPACEPORT_WELCOME':
      return shell(renderSpaceportWelcome(state, view), renderSpaceportWelcomeDock(view));
    case 'SPACEPORT_MARKET':
      return shell(
        renderSpaceportMarket(state, view.dispatch, view.probes),
        <SpaceportMarketActionDock onLeaveMarket={() => view.dispatch({ type: 'LEAVE_MARKET' })} />
      );
    case 'SPACEPORT_JOB_BOARD':
      return shell(
        renderSpaceportJobBoard(state, view),
        <SpaceportJobBoardActionDock onLeave={() => view.dispatch({ type: 'LEAVE_JOB_BOARD' })} />
      );
    case 'SPACEPORT_BANK':
      return shell(
        renderSpaceportBank(state, view.dispatch),
        <SpaceportBankActionDock onLeave={() => view.dispatch({ type: 'LEAVE_BANK' })} />
      );
    case 'ORBITING_BODY':
      return shell(
        renderOrbitingBody(state, view.dispatch, bodyById, view.node.name),
        orbitingBodyDock(state, view, bodyById)
      );
    case 'MINIGAME':
      return renderMinigameStageShell(state, view.dispatch, bodyById, (content, dock) => (
        <div className="relative h-full w-full overflow-hidden bg-background">
          <Screen chrome="none">
            <FullscreenStage dock={dock}>{content}</FullscreenStage>
          </Screen>
        </div>
      ));
    case 'PIRATE_LOSS':
      return shell(
        renderPirateLoss(state),
        <PirateLossActionDock
          onContinueTransit={() => view.dispatch({ type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} })}
        />
      );
    case 'END_GAME':
      return shell(
        renderEndGame(state),
        <EndGameActionDock
          outcome={
            state.endGameOutcome?.outcome ??
            (state.credits < state.bankruptcyCreditLimit ? 'BANKRUPTCY' : 'CODEX_VICTORY')
          }
          showWipFeatures={showWipFeatures}
          seed={state.originalSeed}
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
