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
  args: {
    view: buildView('ACTIVE', {
      scriptId: 'autobot-survey-charter',
      scriptName: 'AutoBot Survey Charter',
      memory: {
        charter: {
          objective: 'SURVEY_SYSTEMS',
          target_systems: 3,
          target_system_id: null,
          systems_surveyed: 1,
          bodies_scanned: 2,
          hops_taken: 1,
          visited_systems: ['sol'],
          completed: false,
          status_reason: 'Warping safely to Alpha Centauri',
        },
        _status: 'Warping safely to Alpha Centauri',
        _holding: false,
      },
    }),
  },
};

export const Holding: Story = {
  args: {
    view: buildView('ACTIVE', {
      scriptId: 'autobot-survey-charter',
      scriptName: 'AutoBot Survey Charter',
      memory: {
        _status: 'Charging solar energy to maintain reserve',
        _holding: true,
      },
    }),
  },
};

export const Completed: Story = {
  args: {
    view: buildView('PAUSED', {
      scriptId: 'autobot-survey-charter',
      scriptName: 'AutoBot Survey Charter',
      memory: {
        charter: {
          objective: 'SURVEY_SYSTEMS',
          target_systems: 3,
          target_system_id: null,
          systems_surveyed: 3,
          bodies_scanned: 5,
          hops_taken: 2,
          visited_systems: ['sol', 'alpha_centauri', 'sirius'],
          completed: true,
          status_reason: 'Surveyed 3 of 3 systems',
        },
        _status: 'Surveyed 3 of 3 systems',
      },
    }),
  },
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
