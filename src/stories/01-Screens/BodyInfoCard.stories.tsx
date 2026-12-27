import type { Meta, StoryObj } from '@storybook/react';
import { BodyInfoCard } from '@/components/screens/BodyInfoCard';
import type { CelestialBody } from '@/lib/game';

const KEPLER_B: CelestialBody = {
  id: 'kepler:p0',
  name: 'Kepler b',
  type: 'planet',
  parentBodyId: null,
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
          'Info card for the planet or moon selected in the Star System Hub. The resource list stays hidden until the body is scanned.',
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

export const Scanned: Story = { args: { body: { ...KEPLER_B, scanned: true } } };

export const ScannedMoon: Story = {
  args: {
    body: {
      ...KEPLER_B,
      id: 'kepler:p0:m0',
      name: 'Kepler b-1',
      type: 'moon',
      parentBodyId: 'kepler:p0',
      scanned: true,
    },
    parentName: 'Kepler b',
  },
};
