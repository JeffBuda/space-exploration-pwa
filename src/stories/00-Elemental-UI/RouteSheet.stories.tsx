import type { Meta, StoryObj } from '@storybook/react';
import { RouteSheet } from '@/components/elements/RouteSheet';
import { noop } from '@/lib/noop';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { ADV_LONG_SYSTEM_NAME, ADV_MULTILINE_ERROR } from '@/stories/adversarialContent';

const SAFE: RouteSheetView = {
  destination: 'Hertz',
  hops: 2,
  energyCost: 3,
  duration: '3m',
  arriveWith: 55,
  safety: { tone: 'success', label: '✓ Safe lanes' },
  stakes: null,
  warpAvailable: true,
  blockedReason: null,
};

const meta: Meta<typeof RouteSheet> = {
  title: '00-Elemental-UI/RouteSheet',
  component: RouteSheet,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**RouteSheet**: the peek at a planned route, a `ModalSheet` with the `sheet` variant. It shows the hops, energy, time and the energy left on arrival, a safety badge, and (when a lane is pirated or unexplored) what an ambush would take. **Begin Transit** is omitted outside a star-system hub, and disabled with a reason when energy is short. The copy comes from the `buildRouteSheetView` view-model.',
      },
    },
  },
  args: { open: true, onOpenChange: noop, onEngage: noop, onClear: noop, view: SAFE },
};

export default meta;
type Story = StoryObj<typeof RouteSheet>;

export const _01_SafeLanes: Story = { name: '01_SafeLanes' };

export const _02_UnexploredLane: Story = {
  name: '02_UnexploredLane',
  args: {
    view: {
      ...SAFE,
      safety: { tone: 'caution', label: '1 unexplored lane' },
      stakes: 'An ambush would take 2 × Au.',
    },
  },
};

export const _03_KnownPiratedLane: Story = {
  name: '03_KnownPiratedLane',
  args: {
    view: {
      ...SAFE,
      safety: { tone: 'danger', label: '☠ 1 pirated lane' },
      stakes: 'Pirates will drain 5 EN: your hold is empty.',
    },
  },
};

export const _04_NotEnoughEnergy: Story = {
  name: '04_NotEnoughEnergy',
  args: { view: { ...SAFE, arriveWith: null, blockedReason: 'Need 8 more EN' } },
};

export const _05_AdversarialContent: Story = {
  name: '05_AdversarialContent',
  args: {
    view: {
      ...SAFE,
      destination: ADV_LONG_SYSTEM_NAME,
      hops: 12,
      energyCost: 48,
      duration: '48m',
      arriveWith: 987654321,
      safety: { tone: 'danger', label: '☠ 2 pirated lanes past the outer rim' },
      stakes: ADV_MULTILINE_ERROR,
    },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest destination name, 12 hops, nine-digit arrival energy, a long pirated-lane safety label, and multiline stakes copy. The sheet stays bottom-contained and Begin Transit stays reachable. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
