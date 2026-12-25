import type { Meta, StoryObj } from '@storybook/react';
import { CargoTab } from '@/components/layout/drawer/CargoTab';
import { NextSection } from '@/components/layout/drawer/MissionsSections';
import { INITIAL_MILESTONE_COUNTERS } from '@/engine/milestoneTracker';
import { selectAchievementsViewModel } from '@/lib/achievements';
import type { DeliveryItem } from '@/lib/contractView';
import type { ProbeLaunchView } from '@/lib/probeView';
import { noop } from '@/lib/noop';

const meta: Meta = {
  title: '02-Bottom-Drawer/Hold and Next tabs',
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'The Hold tab lists the cargo and, under it, the **Probes** section with the Launch Probe control. Missions ▸ **Next** lists the contracts in flight, and a contract that can be handed in here carries **Complete Delivery**.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto h-dvh w-full max-w-[390px] overflow-y-auto border border-border bg-background p-2">
      {children}
    </div>
  );
}

const CARGO = [
  { symbol: 'Fe', quantity: 14 },
  { symbol: 'He', quantity: 6 },
];

const probes = (owned: ProbeLaunchView['owned']): ProbeLaunchView => ({
  owned,
  activeCount: 1,
  getLaunchError: () => null,
  onLaunch: noop,
});

export const HoldWithProbes: Story = {
  name: 'Hold — cargo and probes',
  render: () => (
    <Phone>
      <CargoTab
        cargoHold={CARGO}
        probeLaunch={probes({ recon_mk1: 2, recon_mk2: 1, recon_mk3: 0 })}
      />
    </Phone>
  ),
};

export const HoldWithNoProbesAboard: Story = {
  name: 'Hold — no probes aboard',
  render: () => (
    <Phone>
      <CargoTab
        cargoHold={CARGO}
        probeLaunch={probes({ recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 })}
      />
    </Phone>
  ),
};

const CONTRACT: DeliveryItem['contract'] = {
  id: 'job-demo-1',
  kind: 'passenger',
  passengerName: 'Amara Okafor',
  distanceTier: 'local',
  deadlineBucket: 'session',
  originSystemId: 'sol',
  destinationSystemId: 'kepler',
  hopCount: 1,
  timeLimitSeconds: 3600,
  bidCredits: 120,
  depositCredits: 12,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: 2400,
};

const NAMES = (id: string) => (id === 'kepler' ? 'Kepler' : 'Sol');

const VIEW = selectAchievementsViewModel({
  scannedBodyIds: [],
  discoveredElementIds: [],
  currentLocationId: 'kepler',
  milestones: INITIAL_MILESTONE_COUNTERS,
  unlockedAchievementIds: [],
});

function Next({ item }: { item: DeliveryItem }) {
  return (
    <Phone>
      <NextSection viewModel={VIEW} contracts={[item]} nameOf={NAMES} onComplete={noop} />
    </Phone>
  );
}

export const NextWithDueDelivery: Story = {
  name: 'Next — delivery due, Complete Delivery',
  render: () => <Next item={{ contract: CONTRACT, atDestination: true }} />,
};

export const NextWithBlockedDelivery: Story = {
  name: 'Next — at the destination, cargo short',
  render: () => (
    <Next
      item={{
        contract: { ...CONTRACT, kind: 'element_supply', elementSymbol: 'Fe', elementQuantity: 20 },
        atDestination: true,
        blockReason: 'Not enough units in cargo',
      }}
    />
  ),
};

export const NextWithContractElsewhere: Story = {
  name: 'Next — contract bound elsewhere',
  render: () => <Next item={{ contract: CONTRACT, atDestination: false }} />,
};
