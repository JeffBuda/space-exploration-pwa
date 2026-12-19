import type { Meta, StoryObj } from '@storybook/react';
import { ColonyEstablishPanel } from '@/components/screens/ColonyEstablishPanel';

const meta: Meta<typeof ColonyEstablishPanel> = {
  title: '01-Screens/ColonyEstablishPanel',
  component: ColonyEstablishPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The mining colony establishment mini-game: the current profit-share tier, progress to the next tier, time left to reach it, a tap-to-accelerate button and Finish Colony (enabled once 1% is earned).',
      },
    },
  },
  args: {
    onAccelerate: () => {},
    onFinish: () => {},
  },
};

export default meta;
type Story = StoryObj<typeof ColonyEstablishPanel>;

export const BuildingFirstTier: Story = {
  args: { tier: 0, progressPct: 45, secondsToNext: 330 },
};

export const FinishReady: Story = {
  args: { tier: 3, progressPct: 60, secondsToNext: 1680 },
};

export const MaxTier: Story = {
  args: { tier: 25, progressPct: 100, secondsToNext: 0 },
};
