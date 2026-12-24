import { lookup } from '@/lib/records';
import { buildWarpView } from '@/app/warpView';
import { renderMapDock, renderMapStage } from '@/app/renderMapStage';
import type { MapSheetsControl } from '@/hooks/useMapSheets';
import { noop } from '@/lib/noop';
import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { type CelestialBody } from '@/lib/game';
import {
  MissionBriefScreen,
  MissionBriefActionDock,
} from '@/components/screens/MissionBriefScreen';
import {
  StarTravelScreen,
  StarTravelActionDock,
  TransitToolbarInfo,
} from '@/components/screens/StarTravelScreen';
import { EndGameActionDock } from '@/components/screens/EndGameScreen';
import { Screen } from '@/components/layout/Screen';
import { FullscreenStage } from '@/components/layout/FullscreenStage';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';
import type { BottomDrawerTabData } from '@/components/layout/BottomDrawer';
import type { ChatTabProps } from '@/components/layout/drawer/ChatTab';
import { type HelpBarControl, type HubView, type TransitView } from '@/app/shellTypes';
import { buildGameTabCallbacks } from '@/app/viewModels';
import { screenTutorial } from '@/app/tutorialView';
import { resolveScreenHelp } from '@/lib/screenHelpContent';
import { renderMinigameStageShell, renderEndGame } from '@/app/renderPhases';
import { renderShell } from '@/app/renderShell';
import {
  bankSheet,
  jobBoardSheet,
  marketSheet,
  miningSheet,
  orbitSheet,
  phaseSheet,
  pirateLossSheet,
  welcomeSheet,
  type ShellEnv,
  type SheetSpec,
} from '@/app/phaseSheets';
import { minigameDebugProps } from '@/app/minigameDebug';
import { buildAutopylotHud } from '@/app/autopylotHud';
import { buildHackEncounterProps } from '@/app/hackEncounterView';
import { HackBotEncounterBanner } from '@/components/screens/HackBotEncounterBanner';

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
        tabs={['cargo', 'chat', 'log', 'game', 'debug']}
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

/** Phases that render no sheet of their own have no folded or open sheets to track. */
const NO_SHEETS: MapSheetsControl = {
  minimized: false,
  onMinimizedChange: noop,
};

interface OverMapOptions {
  sheet?: SheetSpec;
  actionDock?: React.ReactNode;
  /** The map frames the ship's own system and docks the hub's actions. */
  hub?: boolean;
}

/** The Star Map as the screen, with the phase's sheet over it and its dock in the shell. */
function overMap(env: ShellEnv, options: OverMapOptions = {}): React.ReactNode {
  const { state, view } = env;
  const { sheet, actionDock, hub } = options;
  const stage = renderMapStage(state, view, env.mapNodes, env.mapEdges, {
    locked: sheet?.locked,
    covered: sheet !== undefined && !view.sheets.minimized,
    hub,
    canScan: !sheet?.locked,
    sheet: sheet ? phaseSheet(view, sheet) : null,
  });
  return renderShell(
    state,
    stage,
    env.gameTabCallbacks,
    view,
    env.mapNodes,
    env.debug,
    env.showWipFeatures,
    env.onToggleShowWipFeatures,
    actionDock,
    view.dispatch
  );
}

function renderHub(env: ShellEnv): React.ReactNode {
  const { state, view } = env;
  const actionDock = (
    <>
      <HackBotEncounterBanner {...buildHackEncounterProps(state, view.dispatch)} />
      {renderMapDock(view)}
    </>
  );
  return overMap(env, { hub: true, actionDock });
}

function renderEndGameScreen(env: ShellEnv): React.ReactNode {
  const { state, view } = env;
  return renderShell(
    state,
    renderEndGame(state),
    env.gameTabCallbacks,
    view,
    env.mapNodes,
    env.debug,
    env.showWipFeatures,
    env.onToggleShowWipFeatures,
    <EndGameActionDock
      outcome={
        state.endGameOutcome?.outcome ??
        (state.credits < state.bankruptcyCreditLimit ? 'BANKRUPTCY' : 'CODEX_VICTORY')
      }
      showWipFeatures={env.showWipFeatures}
      seed={state.originalSeed}
      onEndlessMode={() => view.dispatch({ type: 'CONTINUE_ENDLESS_MODE' })}
      onInspectCodex={noop}
      onNewRun={() => view.dispatch({ type: 'RESET_NEW_RUN' })}
    />,
    view.dispatch
  );
}

function renderMinigameStage(env: ShellEnv): React.ReactNode {
  const { state, view, bodyById } = env;
  return renderMinigameStageShell(state, view.dispatch, bodyById, (content, dock) => (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <Screen chrome="none" autopylot={buildAutopylotHud(state, view.dispatch)}>
        <FullscreenStage dock={dock}>{content}</FullscreenStage>
      </Screen>
    </div>
  ));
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
  const transitNode = mapNodes[hop.fromNodeId] ?? {
    id: hop.fromNodeId,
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
  const warp = buildWarpView(state, view.nowMs);
  const shellView: HubView = {
    ...view,
    node: transitNode,
    bodies: [],
    hubBodyId: null,
    onHubBodySelect: noop,
    sheets: NO_SHEETS,
    dockSlot: { element: null, attach: noop },
    onContinueRoute: noop,
    onGoToDestination: noop,
    isCurrentSystemScanned: true,
    onScanSystem: noop,
  };
  const transitInfo = {
    toName,
    energyCost: hop.energyCost,
    arrivesIn: warp.arrivesIn,
    arrivalClock: warp.arrivalClock,
  };
  const stage = renderMapStage(state, shellView, mapNodes, mapEdges, {
    canScan: false,
    canvasOverlay: <StarTravelScreen {...transitInfo} />,
    toolbarInfo: <TransitToolbarInfo {...transitInfo} />,
  });
  return renderShell(
    state,
    stage,
    gameTabCallbacks,
    shellView,
    mapNodes,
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
  const env: ShellEnv = {
    state,
    view,
    bodyById,
    gameTabCallbacks,
    mapNodes,
    mapEdges,
    debug,
    showWipFeatures,
    onToggleShowWipFeatures,
  };
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- exhaustive over GamePhase union
  switch (state.gamePhase) {
    case 'STAR_SYSTEM_HUB':
      return renderHub(env);
    case 'SPACEPORT_WELCOME':
      return overMap(env, { sheet: welcomeSheet(env) });
    case 'SPACEPORT_MARKET':
      return overMap(env, { sheet: marketSheet(env) });
    case 'SPACEPORT_JOB_BOARD':
      return overMap(env, { sheet: jobBoardSheet(env) });
    case 'SPACEPORT_BANK':
      return overMap(env, { sheet: bankSheet(env) });
    case 'ORBITING_BODY':
      return overMap(env, { sheet: orbitSheet(env) });
    case 'LANDED_MINING':
      return overMap(env, { sheet: miningSheet(env) });
    case 'PIRATE_LOSS':
      return overMap(env, { sheet: pirateLossSheet(env) });
    case 'MINIGAME':
      return renderMinigameStage(env);
    case 'END_GAME':
      return renderEndGameScreen(env);
    default:
      return overMap(env);
  }
}
