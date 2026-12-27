import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { PhaseSheet } from '@/components/layout/PhaseSheet';
import { SpaceportJobBoardScreen } from '@/components/contracts/SpaceportJobBoardScreen';
import { MiningActionDock } from '@/components/screens/MiningScreen';
import { MapStage } from '@/components/map/MapStage';
import { buildFocusPath } from '@/app/contractFocusView';
import { buildJobBoard } from '@/app/contractBoardView';
import { buildMapStageData } from '@/app/mapStageView';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import type { ActiveContract } from '@/engine/gameStateMachine.types';
import { computeRouteSummary, routeAnchorId } from '@/engine/routeEngine';
import type { ContractFocus } from '@/lib/contractFocus';
import { buildKnownMapView } from '@/lib/knownMap';
import { noop } from '@/lib/noop';
import { DemoMapStage } from '../01-Screens/mapStageFixture';
import { describeStageSelection, useDemoSelection } from '../01-Screens/mapStageSelection';

/**
 * Desktop (1440×900) tour of the live Star Map: the map stays interactive beside a docked sheet
 * even while a loop such as mining locks the ship, spaceports read as bright diamonds, and the
 * Job Board's Route button highlights the shortest path to a contract's destination.
 */
function Frame({ children }: { children: React.ReactNode }) {
  return <div className="h-dvh w-full bg-background">{children}</div>;
}

const SEED = 'sol-prime-001';
const EARLY = createInitialGameState(SEED);
const ALL_IDS = Object.keys(EARLY.universeNodes);
/** Late game: every system is charted, so contracts reach several hops away. */
const LATE: GameState = {
  ...EARLY,
  gamePhase: 'SPACEPORT_JOB_BOARD',
  credits: 5000,
  revealedNodeIds: ALL_IDS,
  scannedSystemIds: ALL_IDS,
};

const nameOf = (id: string) => LATE.universeNodes[id]?.name ?? id;
const LISTINGS = getAvailableContractsForPort(LATE, 'sol');
const FARTHEST = LISTINGS.reduce((far, c) => (c.hopCount > far.hopCount ? c : far), LISTINGS[0]);
const HELD: ActiveContract = {
  ...(LISTINGS.find(
    (c) => c.id !== FARTHEST.id && c.destinationSystemId !== FARTHEST.destinationSystemId
  ) ?? LISTINGS[0]),
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: 1800,
};

interface RouteDemoProps {
  /** The destination picked when the story opens; null opens with nothing highlighted. */
  initialDestination: string | null;
  /** Start with an accepted contract in the tray as well as the offers. */
  withActive?: boolean;
}

/** The Job Board beside the live map: every Route button drives the same highlight the app draws. */
function JobBoardRouteDemo({ initialDestination, withActive = false }: RouteDemoProps) {
  const [picked, setPicked] = useState<string | null>(initialDestination);
  const selection = useDemoSelection();
  const state: GameState = { ...LATE, activeContracts: withActive ? [HELD] : [] };
  const { nodes, edges } = buildKnownMapView(state);
  const summary = computeRouteSummary(nodes, edges, routeAnchorId(state), [], state.currentEnergy);
  const { cards, tray } = buildJobBoard(state, LISTINGS);
  const focus: ContractFocus = {
    destinationId: picked,
    onToggle: (id) => setPicked((now) => (now === id ? null : id)),
  };
  const focusPath = picked ? buildFocusPath(edges, routeAnchorId(state), picked) : null;
  return (
    <Frame>
      <MapStage
        {...buildMapStageData(state, nodes, edges, summary)}
        focusPath={focusPath}
        covered
        selection={selection}
        describeSelection={describeStageSelection}
        onEditModeNodeTap={noop}
        onRemoveStopAtIndex={noop}
      >
        <PhaseSheet title="Job Board" caption="Sol" dock={undefined}>
          <SpaceportJobBoardScreen
            systemName="Sol"
            credits={state.credits}
            cards={cards}
            deliveries={tray}
            nameOf={nameOf}
            onAccept={noop}
            onComplete={noop}
            focus={focus}
          />
        </PhaseSheet>
      </MapStage>
    </Frame>
  );
}

const meta: Meta<typeof JobBoardRouteDemo> = {
  title: '02-Core-Shell-And-Map/Desktop Map Interactivity',
  component: JobBoardRouteDemo,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'desktop1440' } },
};

export default meta;
type Story = StoryObj<typeof JobBoardRouteDemo>;

export const MiningMapStaysLive: Story = {
  name: '01 Mining: the map stays live',
  render: () => (
    <Frame>
      <DemoMapStage locked activeRoute={['proxima']}>
        <PhaseSheet
          title="Mining Sol b"
          caption="Sol"
          locked
          lockLabel="Mining"
          dock={<MiningActionDock canAccelerate onAccelerate={noop} onTakeOff={noop} />}
        >
          <p className="p-4 text-body text-muted-foreground">Extraction cycle in progress.</p>
        </PhaseSheet>
      </DemoMapStage>
    </Frame>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'On the desktop deck a locked sheet (mining, ambush, colony build) no longer dims or inerts the map: zoom, charting, the pinned star card and pan all work beside it. Drag the map in any direction: the pan has no limit. Engage Warp stays locked until Take Off.',
      },
    },
  },
};

export const PortsAndPlainStars: Story = {
  name: '02 Spaceports are diamonds',
  render: () => (
    <Frame>
      <DemoMapStage currentLocationId="vega" routeAnchorId="vega" />
    </Frame>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Sol and Proxima have a Spaceport: a bold cyan diamond around the star with a PORT tag. Rigel and Vega have none and stay plain stars.',
      },
    },
  },
};

export const JobBoardRoutePicked: Story = {
  name: '03 Job Board: route to a contract',
  args: { initialDestination: FARTHEST.destinationSystemId },
  render: (args) => <JobBoardRouteDemo {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          'Press Route on an offer to draw the shortest known path from Sol to its destination: bold purple lanes, ringed stars with their names, and a larger ring on the destination. Press it again to clear. The map stays fully interactive.',
      },
    },
  },
};

export const ActiveContractRoutePicked: Story = {
  name: '04 Accepted contract: route in the tray',
  args: { initialDestination: HELD.destinationSystemId, withActive: true },
  render: (args) => <JobBoardRouteDemo {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          'Accepted contracts carry the same Route button, in the Job Board tray and in the drawer’s contract lists (Cargo on desktop, Missions ▸ Next on the phone layout).',
      },
    },
  },
};

export const NothingPicked: Story = {
  name: '05 Nothing picked',
  args: { initialDestination: null },
  render: (args) => <JobBoardRouteDemo {...args} />,
};
