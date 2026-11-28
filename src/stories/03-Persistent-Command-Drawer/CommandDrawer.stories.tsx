import type { Meta, StoryObj } from '@storybook/react';
import { CommandDrawer } from '@/components/game/CommandDrawer';

const meta: Meta<typeof CommandDrawer> = {
  title: '02-Core-Shell-And-Map/CommandDrawer',
  component: CommandDrawer,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**CommandDrawer**: Refactored elemental drawer (Vaul) compositing CargoHoldList, ElementSelector, MiningControls, CodexProgress. Composed entirely from elemental components: ActionButton, StatusBadge, InputControls, ProgressMeter, Tabs, Drawer, Progress. All sample copy neutral per Section 1 rules.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CommandDrawer>;

const CARGO_HOLD = [
  { symbol: 'Au', quantity: 15 },
  { symbol: 'Fe', quantity: 40 },
  { symbol: 'C', quantity: 30 },
];

export const Default: Story = {
  args: {
    energy: 80,
    cargoHold: CARGO_HOLD,
    discoveredCount: 14,
    codexComplete: false,
    onMine: () => console.log('Mined element'),
    onRecharge: () => console.log('Recharged energy'),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Default state: 80 EN energy, cargo hold with Item 01/02/03, 14/118 codex progress. Composed from elemental components: Drawer (Vaul), ActionButton, StatusBadge, InputControls, ProgressMeter.',
      },
    },
  },
};

export const LowEnergy: Story = {
  args: {
    energy: 12,
    cargoHold: CARGO_HOLD,
    discoveredCount: 14,
    codexComplete: false,
    onMine: () => console.log('Mined element'),
    onRecharge: () => console.log('Recharged energy'),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Low-energy state (12 EN): Mine button disabled due to insufficient energy. MiningControls shows disabled state.',
      },
    },
  },
};

export const CodexComplete: Story = {
  args: {
    energy: 100,
    cargoHold: [],
    discoveredCount: 118,
    codexComplete: true,
    onMine: () => console.log('Mined element'),
    onRecharge: () => console.log('Recharged energy'),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Codex complete state (118/118): ProgressMeter shows 100%, CodexComplete badge displays success tone.',
      },
    },
  },
};
