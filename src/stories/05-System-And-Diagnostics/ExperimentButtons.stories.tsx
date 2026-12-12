import type { Meta, StoryObj } from '@storybook/react';
import { ExperimentButtons } from '@/components/layout/drawer/ExperimentButtons';
import { noop } from '@/lib/noop';

const meta: Meta<typeof ExperimentButtons> = {
  title: '05-System-And-Diagnostics/Viewport Experiment Buttons',
  component: ExperimentButtons,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          'One-tap attempts to make iOS refresh its stale viewport while the bottom gap shows, at the top of Comms > Log > Debug. The red-strip experiment is a toggle and reports its pressed state.',
      },
    },
  },
  args: {
    onRun: noop,
    options: [
      { id: 'nudge-scroll', label: 'Nudge scroll', toggle: false, active: false },
      { id: 'reapply-meta', label: 'Re-apply viewport meta', toggle: false, active: false },
      { id: 'lvh-strip', label: 'lvh shell + red strip', toggle: true, active: false },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof ExperimentButtons>;

export const Idle: Story = {};

export const StripOn: Story = {
  args: {
    options: [
      { id: 'nudge-scroll', label: 'Nudge scroll', toggle: false, active: false },
      { id: 'reapply-meta', label: 'Re-apply viewport meta', toggle: false, active: false },
      { id: 'lvh-strip', label: 'lvh shell + red strip', toggle: true, active: true },
    ],
  },
};
