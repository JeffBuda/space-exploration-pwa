import type { Meta, StoryObj } from '@storybook/react';
import { LaneProgress } from '@/components/elements/LaneProgress';

const meta: Meta<typeof LaneProgress> = {
  title: '00-Elemental-UI/LaneProgress',
  component: LaneProgress,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**LaneProgress**: a warp lane drawn as origin ● — ship — ○ destination, composed over `ProgressMeter` so the progressbar semantics and tail easing are shared. The ship icon is decorative.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof LaneProgress>;

const args = { label: 'Warp progress', fromName: 'Sol', toName: 'Proxima Centauri' };

export const _01_MidLane: Story = {
  name: '01_MidLane',
  args: { ...args, progress: 45 },
  render: (a) => (
    <div className="p-4">
      <LaneProgress {...a} />
    </div>
  ),
};

export const _02_JustDeparted: Story = {
  name: '02_JustDeparted',
  args: { ...args, progress: 2 },
  render: (a) => (
    <div className="p-4">
      <LaneProgress {...a} />
    </div>
  ),
};

export const _03_Arriving: Story = {
  name: '03_Arriving',
  args: { ...args, progress: 98 },
  render: (a) => (
    <div className="p-4">
      <LaneProgress {...a} />
    </div>
  ),
};
