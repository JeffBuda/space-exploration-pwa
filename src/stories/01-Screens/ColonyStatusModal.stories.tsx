import type { Meta, StoryObj } from '@storybook/react';
import { ColonyStatusModal } from '@/components/screens/ColonyStatusModal';
import { establishingView } from '@/test/colonyView';

const meta: Meta<typeof ColonyStatusModal> = {
  title: '01-Screens/ColonyStatusModal',
  component: ColonyStatusModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Colony Status for an orbited body: a build shows its tier, progress, the hourly pay now and at the next tier, and Finish Colony (enabled at 1%); an active colony shows its profit share, total profit to date, hourly payout and age. An active colony can be removed from here; a build under way cannot be cancelled.',
      },
    },
  },
  args: {
    open: true,
    onOpenChange: () => {},
    bodyName: 'Drake e',
    onFinish: () => {},
    onRemove: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof ColonyStatusModal>;

export const BuildingBelowFirstTier: Story = {
  args: {
    status: establishingView({ progressPct: 40 }),
  },
};

export const FinishReady: Story = {
  args: {
    status: establishingView({
      tier: 8,
      progressPct: 60,
      secondsToNext: 1680,
      finishable: true,
      hourlyPayoutCr: 128,
      nextTier: 9,
      nextHourlyPayoutCr: 144,
    }),
  },
};

export const ActiveColony: Story = {
  args: {
    status: {
      kind: 'active',
      profitSharePct: 8,
      totalProfitCr: 12450,
      hourlyPayoutCr: 96,
      ageSeconds: 93600,
    },
  },
};
