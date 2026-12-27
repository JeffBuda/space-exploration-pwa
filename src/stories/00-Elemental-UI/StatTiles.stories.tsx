import type { Meta, StoryObj } from '@storybook/react';
import { StatTiles } from '@/components/elements/StatTiles';

const meta: Meta<typeof StatTiles> = {
  title: '00-Elemental-UI/StatTiles',
  component: StatTiles,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**StatTiles**: FactList laid out side by side. It takes the same `facts`, so one list can feed either. Use it where the comparison is the point (pays now vs pays next) and the numbers fit in a row; keep FactList for a statement read down the page. One to three facts share a row; more wrap two to a row.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof StatTiles>;

export const NowVersusNext: Story = {
  args: {
    ariaLabel: 'Colony payout per hour',
    facts: [
      { label: 'Pays now at 0%', value: '0 CR/hr' },
      { label: 'Pays at 1%', value: '14 CR/hr', tone: 'success', emphasis: true },
    ],
  },
};

export const ThreeAcross: Story = {
  args: {
    facts: [
      { label: 'Share', value: '7%' },
      { label: 'Paying', value: '56 CR/hr' },
      { label: 'Earned', value: '1,234 CR', tone: 'success' },
    ],
  },
};

export const Four: Story = {
  args: {
    facts: [
      { label: 'Status', value: 'Active', tone: 'success' },
      { label: 'Profit share', value: '7%', emphasis: true },
      { label: 'Total profit', value: '1,234 CR', tone: 'success' },
      { label: 'Active for', value: '2h 0m' },
    ],
  },
};
