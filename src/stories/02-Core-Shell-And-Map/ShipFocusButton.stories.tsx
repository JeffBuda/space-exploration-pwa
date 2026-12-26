import type { Meta, StoryObj } from '@storybook/react';
import { ShipFocusButton } from '@/components/map/ShipFocusButton';
import { noop } from '@/lib/noop';

const meta: Meta<typeof ShipFocusButton> = {
  title: '02-Core-Shell-And-Map/ShipFocusButton',
  component: ShipFocusButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The one map control for “take me to my ship”. Its icon and name always say what the next tap does: re-centre first (keeping your zoom), then zoom in to the system orbit, then it rests, dimmed, once the ship is centred at the system view. Mid-lane it only ever re-centres, since there is nothing to see around a ship in empty space.',
      },
    },
  },
  args: { step: 'recenter', onPress: noop },
};

export default meta;
type Story = StoryObj<typeof ShipFocusButton>;

export const _01_Recenter: Story = { name: '01_Recenter' };

export const _02_ZoomToSystemOrbit: Story = {
  name: '02_ZoomToSystemOrbit',
  args: { step: 'orbit' },
};

export const _03_ShipCentered: Story = { name: '03_ShipCentered', args: { step: 'locked' } };

export const _04_FloatingOverTheMap: Story = {
  name: '04_FloatingOverTheMap',
  args: { floating: true },
  parameters: { backgrounds: { default: 'dark' } },
};
