import type { Meta, StoryObj } from '@storybook/react';
import { FactList } from '@/components/elements/FactList';

const meta: Meta<typeof FactList> = {
  title: '00-Elemental-UI/FactList',
  component: FactList,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**FactList**: label/value rows for a confirmation sheet or a statement. Values are right-aligned mono so credits line up; tones mark a warning, a debt or a surplus; emphasis rules off a total.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof FactList>;

export const LoanTerms: Story = {
  args: {
    ariaLabel: 'Loan terms',
    facts: [
      { label: 'Principal', value: '500 CR' },
      { label: 'Term', value: '72h at 12%' },
      { label: 'Interest', value: '60 CR' },
      { label: 'Total owed', value: '560 CR', emphasis: true },
    ],
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
};

export const Toned: Story = {
  args: {
    facts: [
      { label: 'Credits on hand', value: '1,200 CR', tone: 'success' },
      { label: 'Cash after payoff', value: '-40 CR', tone: 'danger' },
      { label: "Next hour's bills", value: '9 CR', tone: 'caution' },
    ],
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
};
