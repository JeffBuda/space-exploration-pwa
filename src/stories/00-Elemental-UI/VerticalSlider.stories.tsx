import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { VerticalSlider } from '@/components/elements/VerticalSlider';

const meta: Meta<typeof VerticalSlider> = {
  title: '00-Elemental-UI/VerticalSlider',
  component: VerticalSlider,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          '**VerticalSlider**: an upright slider that fills the height its parent gives it, top = max and bottom = min. It is as wide as its parent, so in a 44px column the whole column is the touch target: press or drag anywhere. Arrow keys step, Page Up / Page Down move ten steps, Home / End jump to the ends, and `valueText` is spoken by screen readers and printed on the thumb.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof VerticalSlider>;

function Demo({ disabled, initial }: { disabled?: boolean; initial: number }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="flex h-72 w-[44px] flex-col bg-card py-1">
      <VerticalSlider
        label="Volume"
        value={value}
        min={0}
        max={100}
        step={5}
        valueText={`${Math.round(value)}%`}
        disabled={disabled}
        onChange={setValue}
      />
    </div>
  );
}

export const _01_Default: Story = { name: '01_Default', render: () => <Demo initial={40} /> };

export const _02_AtTheEnds: Story = {
  name: '02_AtTheEnds',
  render: () => (
    <div className="flex gap-4">
      <Demo initial={0} />
      <Demo initial={100} />
    </div>
  ),
};

export const _03_Disabled: Story = {
  name: '03_Disabled',
  render: () => <Demo initial={60} disabled />,
};
