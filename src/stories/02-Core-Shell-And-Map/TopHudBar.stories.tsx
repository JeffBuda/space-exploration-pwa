import type { Meta, StoryObj } from '@storybook/react';
import { TopHudBar } from '@/components/game/TopHudBar';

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
          '**TopHudBar**: Read-only persistent header displaying: System Name (Sol), Credits as integer (100 CR), Remaining Energy (100 / 100 EN), and solar regen label. Composed from elemental components: StatusBadge (system/credits/energy/regen). All on iOS portrait viewport (390×844px).',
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
  },
  parameters: {
    docs: {
      description: {
        story:
          'Default state: System Sol with full energy (100/100 EN) and 100 credits. Read-only header — no interactive actions.',
      },
    },
  },
};

export const LowEnergy: Story = {
  args: {
    systemName: 'Proxima Centauri',
    credits: 0,
    energy: 12,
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
