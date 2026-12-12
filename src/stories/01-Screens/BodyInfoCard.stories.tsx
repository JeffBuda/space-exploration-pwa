import type { Meta, StoryObj } from '@storybook/react';
import { BodyInfoCard } from '@/components/screens/BodyInfoCard';
import type { CelestialBody } from '@/lib/game';
import { ADV_LONG_BODY_NAME, ADV_LONG_SYSTEM_NAME } from '@/stories/adversarialContent';

const KEPLER_B: CelestialBody = {
  id: 'kepler:p0',
  name: 'Kepler b',
  type: 'planet',
  parentBodyId: null,
  safety: 'unsafe',
  preScanHints: ['Fe', 'Ni'],
  scanned: false,
  minableElements: [
    { symbol: 'Fe', extractionDuration: 30 },
    { symbol: 'Ni', extractionDuration: 40 },
    { symbol: 'Au', extractionDuration: 90 },
  ],
};

const meta: Meta<typeof BodyInfoCard> = {
  title: 'Screens/BodyInfoCard',
  component: BodyInfoCard,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Info card for the planet or moon selected in the Star System Hub. Safe/Unsafe and the full resource list stay hidden until the body is scanned; before that it shows spectral hints only.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 374 }} className="bg-background p-2">
        <Story />
      </div>
    ),
  ],
  args: { body: KEPLER_B },
};
export default meta;

type Story = StoryObj<typeof BodyInfoCard>;

export const Unscanned: Story = {};

export const ScannedUnsafe: Story = { args: { body: { ...KEPLER_B, scanned: true } } };

export const ScannedSafeMoon: Story = {
  args: {
    body: {
      ...KEPLER_B,
      id: 'kepler:p0:m0',
      name: 'Kepler b-1',
      type: 'moon',
      parentBodyId: 'kepler:p0',
      safety: 'safe',
      scanned: true,
    },
    parentName: 'Kepler b',
  },
};

const FULL_ELEMENTS = ['Fe', 'Ni', 'Au', 'Ag', 'Cu', 'Zn', 'Ti', 'Co', 'Cr', 'Mn', 'Pb', 'Sn'].map(
  (symbol, i) => ({ symbol, extractionDuration: 30 + i * 15 })
);

export const AdversarialContent: Story = {
  args: {
    body: {
      ...KEPLER_B,
      name: ADV_LONG_BODY_NAME,
      scanned: true,
      safety: 'unsafe',
      preScanHints: ['Fe', 'Ni', 'Au', 'Ag'],
      minableElements: FULL_ELEMENTS,
    },
    parentName: ADV_LONG_SYSTEM_NAME,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic body and parent names with a fully populated twelve-element resource list. The name wraps inside the card and the resource list stays contained without covering the safety readout. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
