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
          'The mining colony establishment card: the profit-share tier held, progress and time left to the next tier, and what the colony pays an hour now and at the next tier, side by side. Its one button opens Colony Status, where Finish Colony lives. Tap to accelerate is the primary button of the orbit dock, not part of this card.',
      },
    },
  },
  args: {
    onShowStatus: () => {},
    onShowGuide: () => {},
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
