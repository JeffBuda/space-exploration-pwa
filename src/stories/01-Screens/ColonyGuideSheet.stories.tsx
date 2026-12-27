import type { Meta, StoryObj } from '@storybook/react';
import { ColonyGuideSheet } from '@/components/screens/ColonyGuideSheet';
import { noop } from '@/lib/noop';
import { GUIDE_TIERS } from '@/test/colonyControls';

const meta: Meta<typeof ColonyGuideSheet> = {
  title: '01-Screens/ColonyGuideSheet',
  component: ColonyGuideSheet,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The long form of the orbit sheet’s colony card, opened by its info button: the idea, the profit-share tiers with build time and hourly pay, how the income serves the Codex victory, and where the proceeds show up (Comms, Financials, and the Financial log filter).',
      },
    },
  },
  args: {
    open: true,
    onOpenChange: noop,
    tiers: GUIDE_TIERS,
  },
};

export default meta;
type Story = StoryObj<typeof ColonyGuideSheet>;

export const FirstThreeTiers: Story = {};

export const FiveTiers: Story = {
  args: {
    tiers: [
      ...GUIDE_TIERS,
      { tier: 4, buildSeconds: 4800, hourlyPayoutCr: 60 },
      { tier: 5, buildSeconds: 9600, hourlyPayoutCr: 75 },
    ],
  },
};
