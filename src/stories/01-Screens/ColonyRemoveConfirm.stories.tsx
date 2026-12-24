import type { Meta, StoryObj } from '@storybook/react';
import { ColonyRemoveConfirm } from '@/components/screens/ColonyRemoveConfirm';

const meta: Meta<typeof ColonyRemoveConfirm> = {
  title: '01-Screens/ColonyRemoveConfirm',
  component: ColonyRemoveConfirm,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Asks before an active colony is removed or a build is cancelled. Nothing is refunded either way.',
      },
    },
  },
  args: {
    open: true,
    onOpenChange: () => {},
    onConfirm: () => {},
    bodyName: 'Drake e',
  },
};

export default meta;
type Story = StoryObj<typeof ColonyRemoveConfirm>;

export const RemoveActiveColony: Story = {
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

export const CancelBuild: Story = {
  args: {
    status: {
      kind: 'establishing',
      tier: 3,
      progressPct: 60,
      secondsToNext: 1680,
      finishable: true,
    },
  },
};
