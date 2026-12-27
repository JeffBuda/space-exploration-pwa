import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Rocket } from 'lucide-react';
import { CompassPad, type CompassDirection } from '@/components/elements/CompassPad';

const meta: Meta<typeof CompassPad> = {
  title: '00-Elemental-UI/CompassPad',
  component: CompassPad,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**CompassPad**: eight 44px heading buttons laid out as the compass they name (north on top, east on the right) around a centre cell. One heading is picked at a time; a dot marks the headings that have a lane to fly.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CompassPad>;

function PadDemo({ marked }: { marked?: readonly CompassDirection[] }) {
  const [value, setValue] = useState<CompassDirection>('NE');
  return (
    <div className="p-4">
      <CompassPad
        value={value}
        onChange={setValue}
        marked={marked}
        centre={<Rocket className="h-4 w-4" />}
      />
    </div>
  );
}

export const Default: Story = { render: () => <PadDemo /> };

export const WithLaneDots: Story = { render: () => <PadDemo marked={['N', 'E', 'SW']} /> };

export const Disabled: Story = {
  render: () => <CompassPad value="N" onChange={() => undefined} disabled />,
};
