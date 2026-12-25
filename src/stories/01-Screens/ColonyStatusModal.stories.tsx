import type { Meta, StoryObj } from '@storybook/react';
import { ColonyStatusModal } from '@/components/screens/ColonyStatusModal';

const meta: Meta<typeof ColonyStatusModal> = {
  title: '01-Screens/ColonyStatusModal',
  component: ColonyStatusModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Colony Status for an orbited body: a build shows its tier, progress and Finish Colony (enabled at 1%); an active colony shows its profit share, total profit to date, hourly payout and age. An active colony can be removed from here; a build under way cannot be cancelled.',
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
    status: {
      kind: 'establishing',
      tier: 0,
      progressPct: 40,
      secondsToNext: 600,
      finishable: false,
    },
  },
};

export const FinishReady: Story = {
  args: {
    status: {
      kind: 'establishing',
      tier: 8,
      progressPct: 60,
      secondsToNext: 1680,
      finishable: true,
    },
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
