import type { Meta, StoryObj } from '@storybook/react';
import { TopHudBar } from '@/components/game/TopHudBar';
import {
  ADV_LARGE_CREDITS,
  ADV_LONG_BODY_NAME,
  ADV_LONG_SYSTEM_NAME,
} from '@/stories/adversarialContent';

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

export const DenseStats: Story = {
  args: {
    systemName: 'Mining on Kepler b-1',
    locationName: 'Kepler',
    credits: 640,
    energy: 72,
    stats: {
      contractCount: 2,
      maxEnergy: 100,
      timeToFullSeconds: 1680,
      routeLeg: { current: 2, total: 3 },
      probes: { recon: 2, survey: 1 },
      bodyName: 'Kepler b-1',
      routeSynopsis: { fromName: 'Kepler', stops: 2, destinationName: 'Arcturus' },
      mining: { symbol: 'Fe', name: 'Iron', percent: 42 },
      codex: { discovered: 12, total: 118 },
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Information-dense HUD: system › body location, route leg, what is being mined and its percent done, codex discovered/total, contracts held, and the plotted route synopsis ("Kepler · 2 stops to Arcturus").',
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

export const AdversarialContent: Story = {
  args: {
    systemName: ADV_LONG_SYSTEM_NAME,
    locationName: ADV_LONG_BODY_NAME,
    credits: ADV_LARGE_CREDITS,
    energy: 9,
    stats: {
      contractCount: 12,
      maxEnergy: 100,
      timeToFullSeconds: 1680,
      routeLeg: { current: 12, total: 118 },
      probes: { recon: 987654321, survey: 123456789 },
      bodyName: ADV_LONG_BODY_NAME,
      routeSynopsis: {
        fromName: ADV_LONG_SYSTEM_NAME,
        stops: 12,
        destinationName: ADV_LONG_BODY_NAME,
      },
      mining: { symbol: 'Es', name: 'Einsteinium', percent: 100 },
      codex: { discovered: 118, total: 118 },
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): every HUD readout at its boundary at once: longest system/body names, nine-digit credits and probe counts, 12/118 route leg, full codex, and 100% mining. Chrome keeps its rows; designed degradation (hidden synopsis / truncated title, and the stat-chip row scrolling internally instead of clipping) is intentional and asserted in the BT-9 spec. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
