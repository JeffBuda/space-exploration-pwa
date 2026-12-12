import type { Meta, StoryObj } from '@storybook/react';
import { Coins } from 'lucide-react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Tooltip } from '@/components/elements/Tooltip';
import { ADV_MULTILINE_ERROR } from '@/stories/adversarialContent';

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
        <StatusBadge tone="neutral" compact icon={<Coins />} tabIndex={0}>
          1,250 CR
        </StatusBadge>
      </Tooltip>
    </div>
  ),
};

export const AdversarialContent: Story = {
  name: 'AdversarialContent',
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): the multiline error as tooltip copy over a nine-digit credit badge. Focus the badge to open the tip: it must stay inside the viewport. Fixtures: `src/stories/adversarialContent.ts`.',
      },
    },
  },
  render: () => (
    <div className="p-16">
      <Tooltip content={ADV_MULTILINE_ERROR}>
        <StatusBadge tone="neutral" compact icon={<Coins />} tabIndex={0}>
          987,654,321 CR
        </StatusBadge>
      </Tooltip>
    </div>
  ),
};
