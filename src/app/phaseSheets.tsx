import { lookup } from '@/lib/records';
import { colonyCriteria, colonyDockAction, colonyStatusView } from '@/engine/colony';
import { PhaseSheet } from '@/components/layout/PhaseSheet';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { type CelestialBody } from '@/lib/game';
import { PirateLossActionDock } from '@/components/screens/PirateLossScreen';
import { StarSystemActionDock } from '@/components/screens/StarSystemActionDock';
import { OrbitingActionDock } from '@/components/screens/OrbitingScreen';
import { MiningActionDock } from '@/components/screens/MiningScreen';
import { SpaceportMarketActionDock } from '@/components/screens/SpaceportMarketScreen';
import type { GameTabProps } from '@/components/layout/drawer/GameTab';
import { SpaceportJobBoardActionDock } from '@/components/contracts/SpaceportJobBoardScreen';
import { SpaceportBankActionDock } from '@/components/screens/SpaceportBankScreen';
import type { BottomDrawerTabData } from '@/components/layout/BottomDrawer';
import type { HubView } from '@/app/shellTypes';
import {
  renderPirateLoss,
  renderStarSystemHub,
  renderSpaceportWelcome,
  renderSpaceportWelcomeDock,
  renderSpaceportJobBoard,
  renderSpaceportBank,
  renderSpaceportMarket,
  renderOrbitingBody,
  renderLandedMining,
} from '@/app/renderPhases';

export interface ShellEnv {
  state: GameState;
  view: HubView;
  bodyById: Record<string, CelestialBody>;
  gameTabCallbacks: GameTabProps;
  mapNodes: Record<string, StarNode>;
  mapEdges: RouteEdge[];
  debug: BottomDrawerTabData['debug'];
  showWipFeatures: boolean;
  onToggleShowWipFeatures: () => void;
}

/** The sheet a phase draws over the map: what it says, how it ends, and whether it holds the ship. */
export interface SheetSpec {
  title: string;
  caption?: string;
  body: React.ReactNode;
  dock?: React.ReactNode;
  /** Timers, mining and ambush loops: no minimizing, no backdrop dismissal, an inert map. */
  locked?: boolean;
  lockLabel?: string;
  /** Hub system sheet: folding it away closes it instead of leaving a peek bar. */
  closes?: () => void;
}

export function phaseSheet(view: HubView, spec: SheetSpec): React.ReactNode {
  const { sheets } = view;
  return (
    <PhaseSheet
      title={spec.title}
      caption={spec.caption}
      locked={spec.locked}
      lockLabel={spec.lockLabel}
      minimized={spec.closes ? false : sheets.minimized}
      onMinimizedChange={(next) =>
        spec.closes && next ? spec.closes() : sheets.onMinimizedChange(next)
      }
      dock={spec.dock}
    >
      {spec.body}
    </PhaseSheet>
  );
}

function orbitingBodyDock(env: ShellEnv): React.ReactNode {
  const { state, view, bodyById } = env;
  const bodyId = state.selectedBodyId ?? '';
  return (
    <OrbitingActionDock
      isScanned={state.scannedBodyIds.includes(bodyId)}
      bodyName={lookup(bodyById, bodyId)?.name ?? bodyId}
      colony={{
        action: colonyDockAction(state, bodyId),
        criteria: colonyCriteria(state, bodyId),
        status: colonyStatusView(state, bodyId),
        onEstablish: () => view.dispatch({ type: 'ESTABLISH_COLONY', payload: { bodyId } }),
        onFinish: () => view.dispatch({ type: 'FINISH_COLONY', payload: { bodyId } }),
      }}
      onScanBody={() => view.dispatch({ type: 'START_OR_ADVANCE_SCAN', payload: { bodyId } })}
      onApproachLanding={() => view.dispatch({ type: 'APPROACH_LANDING' })}
      onBackToSystem={() => view.dispatch({ type: 'BACK_TO_SYSTEM' })}
    />
  );
}

function bodyNameOf(env: ShellEnv): string {
  const bodyId = env.state.selectedBodyId ?? '';
  return lookup(env.bodyById, bodyId)?.name ?? bodyId;
}

/** Scan <body> is the player's yes and starts the scan at once; a scanned body is only orbited. */
function goToBody(env: ShellEnv, body: CelestialBody): void {
  const { state, view } = env;
  view.onHubBodySelect(null);
  view.dispatch(
    state.scannedBodyIds.includes(body.id)
      ? { type: 'SELECT_BODY', payload: { bodyId: body.id } }
      : { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: body.id } }
  );
}

export function systemSheet(env: ShellEnv): SheetSpec {
  const { view } = env;
  const { node } = view;
  const selectedBody = view.bodies.find((body) => body.id === view.hubBodyId);
  const closes = () => {
    view.onHubBodySelect(null);
    view.sheets.onSystemOpenChange(false);
  };
  return {
    title: `${node.name} System`,
    closes,
    body: renderStarSystemHub(env.state, view),
    dock: (
      <>
        <ProbeLaunchPanel {...view.probes.launch} />
        <StarSystemActionDock
          hasSpaceport={node.hasSpaceport}
          selectedBody={selectedBody}
          selectedBodyParentName={
            view.bodies.find((body) => body.id === selectedBody?.parentBodyId)?.name
          }
          onGoToBody={(body) => goToBody(env, body)}
          onOpenSpaceport={() =>
            view.dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
          }
        />
      </>
    ),
  };
}

export function welcomeSheet({ state, view }: ShellEnv): SheetSpec {
  return {
    title: `${view.node.name} Spaceport`,
    body: renderSpaceportWelcome(state, view),
    dock: renderSpaceportWelcomeDock(view),
  };
}

export function marketSheet({ state, view }: ShellEnv): SheetSpec {
  return {
    title: 'Market',
    caption: view.node.name,
    body: renderSpaceportMarket(state, view.dispatch, view.probes),
    dock: (
      <SpaceportMarketActionDock onLeaveMarket={() => view.dispatch({ type: 'LEAVE_MARKET' })} />
    ),
  };
}

export function jobBoardSheet({ state, view }: ShellEnv): SheetSpec {
  return {
    title: 'Job Board',
    caption: view.node.name,
    body: renderSpaceportJobBoard(state, view),
    dock: (
      <SpaceportJobBoardActionDock onLeave={() => view.dispatch({ type: 'LEAVE_JOB_BOARD' })} />
    ),
  };
}

export function bankSheet({ state, view }: ShellEnv): SheetSpec {
  return {
    title: 'Bank',
    caption: view.node.name,
    body: renderSpaceportBank(state, view.dispatch),
    dock: <SpaceportBankActionDock onLeave={() => view.dispatch({ type: 'LEAVE_BANK' })} />,
  };
}

export function orbitSheet(env: ShellEnv): SheetSpec {
  const { state, view, bodyById } = env;
  const building = state.colonyEstablishment?.bodyId === state.selectedBodyId;
  return {
    title: `Orbiting ${bodyNameOf(env)}`,
    caption: view.node.name,
    locked: building,
    lockLabel: 'Building colony',
    body: renderOrbitingBody(state, view.dispatch, bodyById, view.node.name),
    dock: orbitingBodyDock(env),
  };
}

export function miningSheet(env: ShellEnv): SheetSpec {
  const { state, view, bodyById } = env;
  return {
    title: `Mining ${bodyNameOf(env)}`,
    caption: view.node.name,
    locked: true,
    lockLabel: 'Mining',
    body: renderLandedMining(state, view.dispatch, bodyById, view.node.name),
    dock: (
      <MiningActionDock
        canAccelerate={state.miningElement !== null}
        onAccelerate={(comboTier) =>
          view.dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })
        }
        onTakeOff={() => view.dispatch({ type: 'TAKE_OFF' })}
      />
    ),
  };
}

export function pirateLossSheet({ state, view }: ShellEnv): SheetSpec {
  return {
    title: 'Pirate Ambush',
    locked: true,
    lockLabel: 'Ambushed',
    body: renderPirateLoss(state),
    dock: (
      <PirateLossActionDock
        onContinueTransit={() => view.dispatch({ type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} })}
      />
    ),
  };
}
