import type { Meta, StoryObj } from '@storybook/react';
import { CycleRing } from '@/components/elements/CycleRing';

const meta: Meta<typeof CycleRing> = {
  title: '00-Elemental-UI/CycleRing',
  component: CycleRing,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**CycleRing**: circular countdown for a timed task (an extraction cycle, an orbital scan). The engine owns the timer; the ring only draws it. It is a `progressbar` whose spoken value is the time left (for example "0:18 left in this cycle"), and it animates only under `motion-safe`.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CycleRing>;

export const _01_ExtractionCycle: Story = {
  name: '01_ExtractionCycle',
  args: { label: 'Extraction cycle', progress: 40, remainingSeconds: 18 },
};

export const _02_Start: Story = {
  name: '02_Start',
  args: { label: 'Extraction cycle', progress: 0, remainingSeconds: 30 },
};

export const _03_ScanComplete: Story = {
  name: '03_ScanComplete',
  args: { label: 'Scan', progress: 100, remainingSeconds: 0, caption: 'scan complete' },
};
