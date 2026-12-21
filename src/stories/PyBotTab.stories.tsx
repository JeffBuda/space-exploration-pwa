import type { Meta, StoryObj } from '@storybook/react';
import { PyBotTab } from '@/components/layout/drawer/PyBotTab';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import { buildCopilotState } from '@/test/copilotFixture';

const meta: Meta<typeof PyBotTab> = {
  title: '02-Bottom-Drawer/PyBotTab',
  component: PyBotTab,
  tags: ['autodocs'],
  args: {
    onActivate: () => undefined,
    onDeactivate: () => undefined,
    onPause: () => undefined,
    onResume: () => undefined,
    onResetMemory: () => undefined,
  },
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof PyBotTab>;

export const Idle: Story = {
  args: {
    state: buildCopilotState(),
  },
};

export const Running: Story = {
  args: {
    state: buildCopilotState({
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'ACTIVE',
        scriptId: 'starter-miner',
        scriptName: 'Starter Miner',
        counters: { runs: 21, commandsSent: 9 },
      },
    }),
  },
};

export const Faulted: Story = {
  args: {
    state: buildCopilotState({
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'FAULT',
        scriptId: 'starter-miner',
        scriptName: 'Starter Miner',
        counters: { runs: 3, commandsSent: 1 },
        fault: {
          kind: 'ValueError',
          line: 7,
          col: 4,
          message: 'unknown element symbol',
          stack: [],
          memoryKeys: [{ key: 'target', bytes: 12 }],
        },
      },
    }),
  },
};
