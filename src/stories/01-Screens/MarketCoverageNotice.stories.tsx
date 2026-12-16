import type { Meta, StoryObj } from '@storybook/react';
import { MarketCoverageNotice } from '@/components/screens/MarketCoverageNotice';

const meta: Meta<typeof MarketCoverageNotice> = {
  title: '01-Screens/MarketCoverageNotice',
  component: MarketCoverageNotice,
  tags: ['autodocs'],
  parameters: {
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**MarketCoverageNotice**: how many elements a Spaceport trades, and which held elements it does not, so the player knows to travel to another port to sell them.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-80 p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof MarketCoverageNotice>;

export const AllHeldElementsTraded: Story = {
  args: { listedCount: 24, untradedSymbols: [] },
};

export const SomeHeldElementsNotTraded: Story = {
  args: { listedCount: 22, untradedSymbols: ['Au', 'Pt', 'Og'] },
};
