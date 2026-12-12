import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { ElementalSlider, type SliderTone } from '@/components/elements/ElementalSlider';

const meta: Meta<typeof ElementalSlider> = {
  title: '00-Elemental-UI/ElementalSlider',
  component: ElementalSlider,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**ElementalSlider**: labelled range control with a live readout, min/max captions and optional − / + step buttons. Values are clamped and snapped to `step` before `onChange` fires, and the track keeps a 44px touch target. Tones map to the semantic colour tokens.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ElementalSlider>;

function Demo({ tone, stepButtons }: { tone: SliderTone; stepButtons?: boolean }) {
  const [value, setValue] = useState(3);
  return (
    <ElementalSlider
      label={`${tone} slider`}
      tone={tone}
      unit="Hz"
      stepButtons={stepButtons}
      value={value}
      min={1}
      max={7}
      step={0.1}
      onChange={setValue}
    />
  );
}

export const _01_Tones: Story = {
  name: '01_Tones',
  render: () => (
    <div className="flex w-full flex-col gap-3 p-4">
      <Demo tone="primary" />
      <Demo tone="success" />
      <Demo tone="warning" />
      <Demo tone="danger" />
    </div>
  ),
};

export const _02_StepButtons: Story = {
  name: '02_StepButtons',
  render: () => (
    <div className="w-full p-4">
      <Demo tone="success" stepButtons />
    </div>
  ),
};

export const _03_Disabled: Story = {
  name: '03_Disabled',
  render: () => (
    <div className="w-full p-4">
      <ElementalSlider
        label="Locked slider"
        value={2}
        min={1}
        max={7}
        step={0.1}
        disabled
        onChange={() => undefined}
      />
    </div>
  ),
};
