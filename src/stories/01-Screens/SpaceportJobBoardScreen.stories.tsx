import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Screen } from '@/components/layout/Screen';
import {
  SpaceportJobBoardScreen,
  SpaceportJobBoardActionDock,
} from '@/components/contracts/SpaceportJobBoardScreen';
import { SpaceportWelcomeScreen } from '@/components/screens/SpaceportWelcomeScreen';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import type { ActiveContract, ExpiredContractNotice } from '@/engine/gameStateMachine.types';
import { generatePortContractCatalog, getAvailableContractsForPort } from '@/engine/contractEngine';
import { buildJobBoard } from '@/app/contractBoardView';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import type { ContractSortKey } from '@/lib/contractSort';
import { buildDeliveryItems, formatExpiredContractMessage } from '@/lib/contractView';

const SEED = 'sol-prime-001';
const EARLY = createInitialGameState(SEED);
// Late game: the whole sector has been charted, so Mid-Range and Epic contracts surface.
const LATE: GameState = {
  ...EARLY,
  revealedNodeIds: Object.keys(EARLY.universeNodes),
  scannedSystemIds: Object.keys(EARLY.universeNodes),
};

const nameOf = (id: string) => EARLY.universeNodes[id]?.name ?? id;
const asBoard = (state: GameState): GameState => ({ ...state, gamePhase: 'SPACEPORT_JOB_BOARD' });

function held(state: GameState, index: number, remainingSeconds: number | null): ActiveContract {
  const listing = getAvailableContractsForPort(asBoard(state), 'sol')[index];
  return { ...listing, acceptedAtElapsedSeconds: 0, remainingSeconds };
}

interface BoardProps {
  state: GameState;
  /** Where the ship is for the active tray (defaults to the board's own state). */
  shipAt?: GameState;
  expired?: ExpiredContractNotice;
  /** Pill selected on first render, so a story can land on the filtered board. */
  initialSort?: ContractSortKey;
}

function Board({ state, shipAt, expired, initialSort }: BoardProps) {
  const [credits] = useState(state.credits);
  const listings = getAvailableContractsForPort(asBoard(state), 'sol');
  const { cards } = buildJobBoard(asBoard(state), listings);
  const deliveries = buildJobBoard(asBoard(shipAt ?? state), listings).tray;
  return (
    <Screen
      hudTitle="Job Board"
      systemName="Sol"
      credits={credits}
      energy={state.currentEnergy}
      tabs={['nav', 'cargo', 'chat', 'log', 'game', 'debug']}
      nextStrip={{ title: 'Deliver your contract', detail: 'Turn it in here for the payout.' }}
      helpAlert={
        expired
          ? {
              message: formatExpiredContractMessage(expired, nameOf, deliveries.length),
              onDismiss: () => {},
            }
          : undefined
      }
      actionDock={<SpaceportJobBoardActionDock onLeave={() => {}} />}
    >
      <SpaceportJobBoardScreen
        systemName="Sol"
        credits={credits}
        cards={cards}
        deliveries={deliveries}
        nameOf={nameOf}
        onAccept={() => {}}
        onComplete={() => {}}
        initialSort={initialSort}
      />
    </Screen>
  );
}

const meta: Meta<typeof Board> = {
  title: '01-Screens/Spaceport Job Board',
  component: Board,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'Spaceport Job Board: the engine fog-of-war filter (`getAvailableContractsForPort`) decides which contracts exist on screen. Each card shows CR per EN, feasibility and what the hold still needs.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof Board>;

export const FogOfWarEarlySolBoard: Story = {
  name: 'Fog-of-War Early Sol Board',
  parameters: {
    docs: {
      description: {
        story: 'New game at Sol: only Local contracts to revealed neighbors are on offer.',
      },
    },
  },
  args: { state: { ...EARLY, credits: 250 } },
};

export const ExpandedLateGameBoard: Story = {
  name: 'Expanded Late-Game Board (Epic Contracts)',
  args: { state: { ...LATE, credits: 5000 } },
};

export const WallClockDeadlineSpread: Story = {
  name: 'Wall-Clock Deadline Spread (5m to 7d, No deadline)',
  parameters: {
    docs: {
      description: {
        story:
          'Every Starport mixes sprint (5m–45m), session (2h–12h), multi-day (1d–7d) and untimed contracts. Payout scales with hop count and deadline urgency; every contract asks for an upfront deposit.',
      },
    },
  },
  args: { state: { ...LATE, credits: 50000 } },
};

export const DecisionCards: Story = {
  name: 'Decision Cards (CR/EN, Feasibility, Status)',
  parameters: {
    docs: {
      description: {
        story:
          'Every card states reward, CR per EN, the trip and whether it fits the deadline, what the hold still needs, and the deposit. Sort by Best CR/EN, Soonest or ★ On the way.',
      },
    },
  },
  args: { state: { ...LATE, credits: 5000 } },
};

const FILTER_DEST = getAvailableContractsForPort(asBoard(LATE), 'sol')[0].destinationSystemId;
const OFF_COURSE_STOP = EARLY.universeEdges
  .map((edge) =>
    edge.sourceId === 'sol' ? edge.targetId : edge.targetId === 'sol' ? edge.sourceId : ''
  )
  .find(
    (id) =>
      id !== '' &&
      EARLY.revealedNodeIds.includes(id) &&
      !getAvailableContractsForPort(asBoard(LATE), 'sol').some((l) => l.destinationSystemId === id)
  );

export const OnTheWayFilterPlottedRoute: Story = {
  name: '★ On the Way Filter (Plotted Route)',
  parameters: {
    docs: {
      description: {
        story:
          'The ★ On the way pill filters (not just sorts): only contracts whose destination is a stop on the plotted route stay, each badged ★ On the way. Best CR/EN and Soonest still show every offer.',
      },
    },
  },
  render: () => (
    <Board
      state={{ ...LATE, credits: 5000, activeRoute: [FILTER_DEST] }}
      initialSort="on_the_way"
    />
  ),
};

export const OnTheWayFilterSavedCourseOnly: Story = {
  name: '★ On the Way Filter (Saved Course, Nothing Plotted)',
  parameters: {
    docs: {
      description: {
        story:
          'Same filter with an empty plotted route: the saved course on the star map supplies the stops, so contracts to those systems stay badged and visible.',
      },
    },
  },
  render: () => (
    <Board
      state={{
        ...LATE,
        credits: 5000,
        activeRoute: [],
        routeSlots: { [SAVED_COURSE_SLOT_ID]: [FILTER_DEST] },
      }}
      initialSort="on_the_way"
    />
  ),
};

export const OnTheWayFilterNoMatches: Story = {
  name: '★ On the Way Filter (No Matches on Course)',
  parameters: {
    docs: {
      description: {
        story:
          'The plotted route stops somewhere no contract goes: the board explains the empty filter instead of silently showing an empty list. Switching to Best CR/EN brings every offer back.',
      },
    },
  },
  render: () => (
    <Board
      state={{ ...LATE, credits: 5000, activeRoute: OFF_COURSE_STOP ? [OFF_COURSE_STOP] : [] }}
      initialSort="on_the_way"
    />
  ),
};

export const AcceptGated: Story = {
  name: 'Accept Disabled With a Reason (No Credits)',
  args: { state: { ...LATE, credits: 0 } },
};

export const ReadyToDeliver: Story = {
  name: 'Ready-to-Deliver State',
  render: () => {
    const contract = held(LATE, 0, 1800);
    const here: GameState = {
      ...LATE,
      credits: 300,
      currentLocationId: contract.destinationSystemId,
      activeContracts: [contract],
    };
    return <Board state={{ ...LATE, credits: 300, activeContracts: [contract] }} shipAt={here} />;
  },
};

export const UntimedContractReady: Story = {
  name: 'Untimed Contract Ready to Deliver (No deadline)',
  render: () => {
    const contract: ActiveContract = {
      ...held(LATE, 0, null),
      timeLimitSeconds: null,
      deadlineBucket: 'untimed',
    };
    const here: GameState = {
      ...LATE,
      credits: 300,
      currentLocationId: contract.destinationSystemId,
      activeContracts: [contract],
    };
    return <Board state={{ ...LATE, credits: 300, activeContracts: [contract] }} shipAt={here} />;
  },
};

export const ExpiredContractAlert: Story = {
  name: 'Expired Contract Alert in the Contextual Help Slot',
  render: () => {
    const [expired] = generatePortContractCatalog(LATE, 'sol');
    const notice: ExpiredContractNotice = {
      id: expired.id,
      kind: expired.kind,
      title: expired.passengerName ?? `${expired.elementQuantity} ${expired.elementSymbol}`,
      originSystemId: 'sol',
      destinationSystemId: expired.destinationSystemId,
      depositCredits: expired.depositCredits,
      bidCredits: expired.bidCredits,
      expiredAtTick: 600,
    };
    return <Board state={{ ...EARLY, credits: 250 }} expired={notice} />;
  },
};

export const WelcomeScreenReadyCard: Story = {
  name: 'Spaceport Welcome with Ready Delivery',
  render: () => {
    const contract = held(LATE, 0, 900);
    const here: GameState = {
      ...LATE,
      gamePhase: 'SPACEPORT_WELCOME',
      currentLocationId: contract.destinationSystemId,
      activeContracts: [contract],
    };
    return (
      <Screen
        hudTitle="In Spaceport"
        systemName={nameOf(contract.destinationSystemId)}
        credits={300}
      >
        <SpaceportWelcomeScreen
          systemName={nameOf(contract.destinationSystemId)}
          deliveries={buildDeliveryItems(here)}
          nameOf={nameOf}
          onCompleteContract={() => {}}
        />
      </Screen>
    );
  },
};
