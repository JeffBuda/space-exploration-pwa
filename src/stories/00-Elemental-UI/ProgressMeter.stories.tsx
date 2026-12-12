import type { Meta, StoryObj } from '@storybook/react';
import { ProgressMeter } from '@/components/elements/ProgressMeter';

const meta: Meta<typeof ProgressMeter> = {
  title: '00-Elemental-UI/ProgressMeter',
  component: ProgressMeter,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**ProgressMeter**: Elemental progress bar solving meter/label/overlay problems. Built on shadcn/ui Progress (@radix-ui/react-progress) extended with Tailwind width/easing utilities. Covers 0%, 25%, 50%, 85%, 100% states, indeterminate/active animation, and non-linear visual acceleration in the final 20% segment.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ProgressMeter>;

export const _01_ProgressStates: Story = {
  name: '01_ProgressStates',
  render: () => (
    <div className="flex w-full flex-col gap-5 p-4">
      <ProgressMeter value={0} label="Progress" showValue />
      <ProgressMeter value={25} label="Progress" showValue />
      <ProgressMeter value={50} label="Progress" showValue />
      <ProgressMeter value={85} label="Progress" showValue />
      <ProgressMeter value={100} label="Progress" showValue />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ProgressMeter** 0%/25%/50%/85%/100% states. Linear fill with value label and numeric readout.',
      },
    },
  },
};

export const _02_Indeterminate: Story = {
  name: '02_Indeterminate',
  render: () => (
    <div className="w-full p-4">
      <ProgressMeter value={0} indeterminate label="Progress" />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ProgressMeter** indeterminate/active animation via CSS animation (element-indeterminate sweep). For loading or ongoing activity.',
      },
    },
  },
};

export const _03_NonLinearTail: Story = {
  name: '03_NonLinearTail',
  render: () => (
    <div className="w-full p-4">
      <ProgressMeter value={90} label="Progress" showValue accelerateTail />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ProgressMeter** with `accelerateTail` — non-linear visual acceleration in the final 20% segment (90% → 95%). Draws attention to completion.',
      },
    },
  },
};

export const _04_LongTask: Story = {
  name: '04_LongTask',
  render: () => (
    <div className="w-full p-4">
      <ProgressMeter value={35} label="Mining Cycle" showValue />
      <p className="mt-2 text-[10px] text-muted-foreground">
        Live task progress for an ongoing cycle.
      </p>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story: '**ProgressMeter** long-running task context (mining cycle) with live value.',
      },
    },
  },
};

export const _05_Tones: Story = {
  name: '05_Tones',
  render: () => (
    <div className="flex w-full flex-col gap-5 p-4">
      <ProgressMeter value={60} label="Neutral" showValue tone="neutral" />
      <ProgressMeter value={60} label="Action" showValue tone="action" />
      <ProgressMeter value={60} label="Success" showValue tone="success" />
      <ProgressMeter value={60} label="Caution" showValue tone="caution" />
      <ProgressMeter value={60} label="Danger" showValue tone="danger" />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ProgressMeter** `tone` colours the fill: neutral, action (default), success, caution, danger.',
      },
    },
  },
};

export const _07_LongLabel: Story = {
  name: '07_LongLabel',
  render: () => (
    <div className="w-full p-4">
      <ProgressMeter
        value={35}
        label="Extracting volatile compounds from the fractured regolith crust"
        showValue
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9; BT-7 stress story): a long task label beside the value readout. The label may wrap, but the value must stay fully visible and never be overlapped by the label.',
      },
    },
  },
};

export const _06_TargetZone: Story = {
  name: '06_TargetZone',
  render: () => (
    <div className="flex w-full flex-col gap-5 p-4">
      <ProgressMeter value={40} label="Below band" showValue zone={{ from: 60, to: 85 }} />
      <ProgressMeter value={70} label="Inside band" showValue zone={{ from: 60, to: 85 }} />
      <ProgressMeter value={92} label="Above band" showValue zone={{ from: 60, to: 85 }} />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ProgressMeter** `zone` marks a target range under the bar (here 60-85%) so the value can be read as below, inside or above it. The range is announced as "Target 60-85%".',
      },
    },
  },
};
