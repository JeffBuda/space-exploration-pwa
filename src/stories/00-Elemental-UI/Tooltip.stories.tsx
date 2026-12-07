import type { Meta, StoryObj } from '@storybook/react';
import { Coins } from 'lucide-react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Tooltip } from '@/components/elements/Tooltip';

const meta: Meta<typeof Tooltip> = {
  title: '00-Elemental-UI/Tooltip',
  component: Tooltip,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          '**Tooltip**: Elemental hover/focus hint for desktop. Touch input never opens it, so pair it with an `aria-label` on the trigger and keep essential information elsewhere.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof Tooltip>;

export const OnBadge: Story = {
  render: () => (
    <div className="p-16">
      <Tooltip content="Credits (CR): your spendable money.">
        <StatusBadge tone="inactive" compact icon={<Coins />} tabIndex={0}>
          1,250 CR
        </StatusBadge>
      </Tooltip>
    </div>
  ),
};
