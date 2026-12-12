import type { Meta, StoryObj } from '@storybook/react';
import { Store } from 'lucide-react';
import { HubTile } from '@/components/screens/HubTile';
import { noop } from '@/lib/noop';
import { ADV_LONG_SYSTEM_NAME } from '@/stories/adversarialContent';

const meta: Meta<typeof HubTile> = {
  title: '01-Screens/HubTile',
  component: HubTile,
  tags: ['autodocs'],
  parameters: {
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**HubTile**: one tap target in the Spaceport hub grid: icon, label and an optional count chip. At least 72px tall.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="grid w-64 grid-cols-2 gap-2 p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof HubTile>;

export const WithBadge: Story = {
  args: {
    icon: <Store className="h-4 w-4" />,
    label: 'Market',
    badge: '★ 2 for Codex',
    onPress: noop,
  },
};

export const NoBadge: Story = {
  args: { icon: <Store className="h-4 w-4" />, label: 'Star Map', onPress: noop },
};

export const AdversarialContent: Story = {
  args: {
    icon: <Store className="h-4 w-4" />,
    label: ADV_LONG_SYSTEM_NAME,
    badge: '★ 118 elements undiscovered',
    onPress: noop,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic hub label in a half-width grid tile with the longest count chip. The tile keeps its 72px floor and the label/chip stay inside the tile instead of widening the grid cell. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
