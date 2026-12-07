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
import {
  buildDeliveryItems,
  formatExpiredContractMessage,
  type DeliveryItem,
} from '@/lib/contractView';
import { resolveHelpText } from '@/lib/helpText';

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
  deliveries?: readonly DeliveryItem[];
  /** Listing opened in the detail view on first render. */
  openListing?: boolean;
  expired?: ExpiredContractNotice;
}

function Board({ state, deliveries = [], expired }: BoardProps) {
  const [credits] = useState(state.credits);
  const listings = getAvailableContractsForPort(asBoard(state), 'sol');
  return (
    <Screen
      hudTitle="Job Board"
      systemName="Sol"
      credits={credits}
      energy={state.currentEnergy}
      tabs={['nav', 'cargo', 'chat', 'log', 'game', 'debug']}
      helpText={resolveHelpText({ ...state, gamePhase: 'SPACEPORT_JOB_BOARD' })}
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
        listings={listings}
        deliveries={deliveries}
        nameOf={nameOf}
        onAccept={() => {}}
        onComplete={() => {}}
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
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          'Spaceport Job Board: the engine fog-of-war filter (`getAvailableContractsForPort`) decides which contracts exist on screen. Tap a listing for its detail view.',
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

export const DetailView: Story = {
  name: 'Detail View',
  parameters: {
    docs: {
      description: {
        story: 'Tap any listing to open its detail card (Accept Contract / Back to Listings).',
      },
    },
  },
  args: { state: { ...LATE, credits: 5000 } },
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
    const deliveries = buildDeliveryItems({ ...here, gamePhase: 'SPACEPORT_JOB_BOARD' });
    return (
      <Board
        state={{ ...LATE, credits: 300, activeContracts: [contract] }}
        deliveries={deliveries}
      />
    );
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
    const deliveries = buildDeliveryItems({ ...here, gamePhase: 'SPACEPORT_JOB_BOARD' });
    return (
      <Board
        state={{ ...LATE, credits: 300, activeContracts: [contract] }}
        deliveries={deliveries}
      />
    );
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
        hudTitle="In Space Port"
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
