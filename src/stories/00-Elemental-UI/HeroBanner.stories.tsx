import type { Meta, StoryObj } from '@storybook/react';
import { HeroBanner } from '@/components/elements/HeroBanner';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { CelestialBodyArt } from '@/components/celestial/CelestialBodyArt';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';

const meta: Meta<typeof HeroBanner> = {
  title: '00-Elemental-UI/HeroBanner',
  component: HeroBanner,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**HeroBanner**: a short full-width banner for a focal picture. The title and chips sit over the left, the art on the right, whole and never cropped. Its height follows the viewport (5.5rem to 9rem), so a sheet keeps its picture without pushing its controls below the fold. Use it where a square picture would take the screen: orbiting a body, a station, a discovery.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof HeroBanner>;

const planet = getBodyVisualSpec('storybook-sector-13', { id: 'earth', kind: 'planet' });

export const Planet: Story = {
  args: {
    title: 'Earth',
    art: <CelestialBodyArt spec={planet} label="Earth" />,
    badges: (
      <>
        <StatusBadge tone="neutral" compact>
          1 moon
        </StatusBadge>
        <StatusBadge tone="success" compact>
          Colony active · 5%
        </StatusBadge>
      </>
    ),
  },
};

export const Unscanned: Story = {
  args: {
    title: 'Leavitt b',
    art: <CelestialBodyArt spec={planet} muted label="Leavitt b, unscanned" />,
  },
};

export const LongName: Story = {
  args: {
    title: 'Kepler-442 b Prime',
    art: <CelestialBodyArt spec={planet} label="Kepler-442 b Prime" />,
    badges: (
      <StatusBadge tone="neutral" compact>
        12 moons
      </StatusBadge>
    ),
  },
};
