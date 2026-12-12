import type { Meta, StoryObj } from '@storybook/react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { ActionButton } from '@/components/elements/ActionButton';
import { ADV_EXTREME_LABEL, ADV_LARGE_COUNT, ADV_LONG_LABEL } from '@/stories/adversarialContent';

const SAMPLE_TASKS = [
  { id: 'task-1', name: 'Ore Mining Cycle', target: 300, elapsed: 180, progress: 60 },
  { id: 'task-2', name: 'Cooldown Period', target: 60, elapsed: 50, progress: 83.33 },
];

function TimedTaskCardWithCadenceBoost({ tasks = SAMPLE_TASKS }: { tasks?: typeof SAMPLE_TASKS }) {
  return (
    <div className="flex max-w-full flex-col gap-5 p-4">
      <h2 className="text-sm font-semibold text-foreground">Timed Task Card</h2>

      {tasks.map((task) => (
        <div key={task.id} className="min-h-[160px] overflow-y-auto rounded-lg border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <StatusBadge tone="neutral">{task.name}</StatusBadge>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {task.name} ({task.elapsed}s / {task.target}s)
              </p>
            </div>
            <div className="w-24">
              <ProgressMeter value={task.progress} label="Progress" showValue accelerateTail />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <CadenceClickerButton label="Boost" disabled={false} showFeedback />
          </div>
        </div>
      ))}

      <div className="flex gap-3 pt-4">
        <ActionButton variant="default">Reset All</ActionButton>
        <ActionButton variant="secondary">Cancel</ActionButton>
      </div>
    </div>
  );
}

const meta: Meta<typeof TimedTaskCardWithCadenceBoost> = {
  title: '00-Elemental-Compositions/TimedTaskCardWithCadenceBoost',
  component: TimedTaskCardWithCadenceBoost,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**TimedTaskCardWithCadenceBoost**: Composes StatusBadge, ProgressMeter, CadenceClickerButton, and ActionButton into a reusable timed-task card showing live progress, cadence multiplier feedback, and completion/reset controls. Neutral task names (Ore Mining Cycle, Cooldown Period) and labels per Section 1. Local useState only.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof TimedTaskCardWithCadenceBoost>;

export const _01_TimedTaskCard: Story = {
  name: '01_TimedTaskCard',
  render: () => <TimedTaskCardWithCadenceBoost />,
};

export const _02_TwoTasks: Story = {
  name: '02_TwoTasks',
  render: () => <TimedTaskCardWithCadenceBoost />,
  parameters: {
    docs: {
      description: {
        story:
          'Shows two concurrent timed tasks with separate progress and cadence combo feedback.',
      },
    },
  },
};

export const _03_AdversarialContent: Story = {
  name: '03_AdversarialContent',
  render: () => (
    <TimedTaskCardWithCadenceBoost
      tasks={[
        {
          id: 'adv-1',
          name: ADV_LONG_LABEL,
          target: 999999999,
          elapsed: ADV_LARGE_COUNT,
          progress: 12.35,
        },
        { id: 'adv-2', name: ADV_EXTREME_LABEL, target: 60, elapsed: 59, progress: 98.33 },
      ]}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic and deliberately extreme task names with nine-digit elapsed/target counts. Names stay inside their card, the meter keeps its set width, and boost/reset rows keep the 44px floor. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
