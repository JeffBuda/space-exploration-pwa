import type { Meta, StoryObj } from '@storybook/react';
import { ColonyEstablishPanel } from '@/components/screens/ColonyEstablishPanel';
import { establishingView } from '@/test/colonyView';

const meta: Meta<typeof ColonyEstablishPanel> = {
  title: '01-Screens/ColonyEstablishPanel',
  component: ColonyEstablishPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The mining colony establishment mini-game: the current profit-share tier, progress to the next tier, time left to reach it, what the colony pays an hour now and at the next tier, and a tap-to-accelerate button. Finish Colony lives in Colony Status.',
      },
    },
  },
  args: {
    onAccelerate: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof ColonyEstablishPanel>;

export const BuildingFirstTier: Story = {
  args: { build: establishingView({ progressPct: 45, secondsToNext: 330 }) },
};

export const FinishReady: Story = {
  args: {
    build: establishingView({
      tier: 3,
      progressPct: 60,
      secondsToNext: 1680,
      finishable: true,
      hourlyPayoutCr: 48,
      nextTier: 4,
      nextHourlyPayoutCr: 64,
    }),
  },
};

export const MaxTier: Story = {
  args: {
    build: establishingView({
      tier: 25,
      progressPct: 100,
      secondsToNext: 0,
      finishable: true,
      hourlyPayoutCr: 400,
      nextTier: null,
      nextHourlyPayoutCr: null,
    }),
  },
};
