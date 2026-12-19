import type { Meta, StoryObj } from '@storybook/react';
import { LoansTab } from '@/components/layout/drawer/LoansTab';
import { noop } from '@/lib/noop';

const meta: Meta<typeof LoansTab> = {
  title: '02-Bottom-Drawer/LoansTab',
  component: LoansTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          "Comms ▸ Loans: active bank loans with payoff figures and Pay Balance behind a confirmation sheet. Ordered after Financials in the Comms tab's sub-tabs. The populated list is shown in LoansSection.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof LoansTab>;

export const Empty: Story = {
  args: { loans: [], onPayoffLoan: noop },
};
