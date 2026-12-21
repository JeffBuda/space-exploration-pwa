import type { Meta, StoryObj } from '@storybook/react';
import { PyBotStatusPill } from '@/components/map/PyBotStatusPill';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { PyBotMode } from '@/engine/gameStateMachine.types';
import { pybotPillViewFromSlice } from '@/lib/pybotView';

function buildView(mode: PyBotMode, extra: Partial<typeof INITIAL_PYBOT_SLICE> = {}) {
  const view = pybotPillViewFromSlice({
    ...INITIAL_PYBOT_SLICE,
    mode,
    scriptId: 'starter-miner',
    scriptName: 'Starter Miner',
    counters: { runs: 14, commandsSent: 6 },
    ...extra,
  });
  if (view === null) {
    throw new Error(`Expected non-null pill view for mode ${mode}`);
  }
  return view;
}

const meta: Meta<typeof PyBotStatusPill> = {
  title: '02-Core-Shell-And-Map/PyBotStatusPill',
  component: PyBotStatusPill,
  tags: ['autodocs'],
  args: {
    onAction: () => undefined,
  },
  parameters: { layout: 'centered' },
};

export default meta;
type Story = StoryObj<typeof PyBotStatusPill>;

export const Idle: Story = {
  args: { view: buildView('IDLE') },
};

export const Running: Story = {
  args: { view: buildView('ACTIVE') },
};

export const Paused: Story = {
  args: { view: buildView('PAUSED') },
};

export const Fault: Story = {
  args: {
    view: buildView('FAULT', {
      fault: {
        kind: 'ZeroDivisionError',
        line: 12,
        col: 8,
        message: 'division by zero',
        stack: [],
        memoryKeys: [],
      },
    }),
  },
};
