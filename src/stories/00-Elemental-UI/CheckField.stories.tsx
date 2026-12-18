import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { CheckField } from '@/components/elements/CheckField';

const meta: Meta<typeof CheckField> = {
  title: '00-Elemental-UI/CheckField',
  component: CheckField,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**CheckField**: a labelled checkbox on a 44px touch row. The whole row toggles, not only the box. Used for a yes/no mark the player makes on a screen, such as "I understand this screen" in the tutorial.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CheckField>;

function CheckFieldDemo({ initial, disabled }: { initial: boolean; disabled?: boolean }) {
  const [checked, setChecked] = useState(initial);
  return (
    <div className="p-4">
      <CheckField
        checked={checked}
        onChange={setChecked}
        label="I understand this screen"
        disabled={disabled}
      />
    </div>
  );
}

export const _01_Unchecked: Story = {
  name: '01_Unchecked',
  render: () => <CheckFieldDemo initial={false} />,
};

export const _02_Checked: Story = {
  name: '02_Checked',
  render: () => <CheckFieldDemo initial />,
};

export const _03_Disabled: Story = {
  name: '03_Disabled',
  render: () => <CheckFieldDemo initial={false} disabled />,
};
