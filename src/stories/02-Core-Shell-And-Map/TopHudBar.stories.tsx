import type { Meta, StoryObj } from '@storybook/react';
import { TopHudBar } from '@/components/game/TopHudBar';
import { X } from 'lucide-react';

const meta: Meta<typeof TopHudBar> = {
  title: '02-Core-Shell-And-Map/TopHudBar',
  component: TopHudBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**TopHudBar**: Read-only persistent header displaying: System Name (Sol), Credits as integer (100 CR), Remaining Energy (100 / 100 EN), and Settings/Menu button (⚙). Composed from elemental components: ActionButton (settings), StatusBadge (credits/energy). All on iOS portrait viewport (390×844px).',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof TopHudBar>;

export const Default: Story = {
  args: {
    systemName: 'Sol',
    credits: 100,
    energy: 100,
    onSettingsClick: () => console.log('Settings opened'),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Default state: System Sol with full energy (100/100 EN) and 100 credits. Settings button uses ActionButton.',
      },
    },
  },
};

export const LowEnergy: Story = {
  args: {
    systemName: 'Proxima Centauri',
    credits: 0,
    energy: 12,
    onSettingsClick: () => console.log('Settings opened'),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Low-energy state: Credits displayed as whole integer, Energy (12 / 100 EN). Composed from elemental components.',
      },
    },
  },
};
