import { lookup } from '@/lib/records';
import { colonyStatusView } from '@/engine/colony';
import { PhaseSheet, type PhaseSheetSize } from '@/components/layout/PhaseSheet';
import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { type CelestialBody } from '@/lib/game';
import { PirateLossActionDock } from '@/components/screens/PirateLossScreen';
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
  /** `tall` for a sheet that is one focused task (see PhaseSheet); the default leaves the map readable. */
  size?: PhaseSheetSize;
}

export function phaseSheet(view: HubView, spec: SheetSpec): React.ReactNode {
  const { sheets } = view;
  return (
    <PhaseSheet
      title={spec.title}
      caption={spec.caption}
      locked={spec.locked}
      lockLabel={spec.lockLabel}
      size={spec.size}
      minimized={sheets.minimized}
      onMinimizedChange={sheets.onMinimizedChange}
      dock={spec.dock}
    >
      {spec.body}
    </PhaseSheet>
  );
}

function orbitingBodyDock(env: ShellEnv): React.ReactNode {
  const { state, view, bodyById } = env;
  const bodyId = state.selectedBodyId ?? '';
  const colony = colonyStatusView(state, bodyId);
  const building = colony.kind === 'establishing';
  return (
    <OrbitingActionDock
      isScanned={state.scannedBodyIds.includes(bodyId)}
      bodyName={lookup(bodyById, bodyId)?.name ?? bodyId}
      onAccelerateColonyBuild={
        building
          ? (comboTier) => view.dispatch({ type: 'TIME_SKIP_CLICK', payload: { comboTier } })
          : undefined
      }
      colonyBuildComplete={colony.kind === 'establishing' ? colony.nextTier === null : false}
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
  return {
    title: `Orbiting ${bodyNameOf(env)}`,
    caption: view.node.name,
    size: 'tall',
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
