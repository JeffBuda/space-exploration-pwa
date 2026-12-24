import type { Meta, StoryObj } from '@storybook/react';
import { AutoPylotHudRow } from '@/components/game/AutoPylotHudRow';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { PyBotMode, PyBotSlice } from '@/engine/gameStateMachine.types';
import { autopylotHudView, type AutoPylotHudModel } from '@/lib/autopylotHud';
import { noop } from '@/lib/noop';

const CHARTER_MEMORY = {
  charter: {
    objective: 'SURVEY_SYSTEMS',
    target_systems: 3,
    target_system_id: null,
    systems_surveyed: 1,
    bodies_scanned: 0,
    hops_taken: 1,
    visited_systems: ['sol'],
    completed: false,
    status_reason: 'In warp transit — awaiting arrival',
  },
  orders: { max_hops: 10 },
};

function slice(mode: PyBotMode, overrides: Partial<PyBotSlice> = {}): PyBotSlice {
  return {
    ...INITIAL_PYBOT_SLICE,
    mode,
    scriptId: 'autobot-survey-charter',
    scriptName: 'AutoBot Survey Charter',
    memory: CHARTER_MEMORY,
    ...overrides,
  };
}

function modelOf(pybot: PyBotSlice): AutoPylotHudModel {
  const view = autopylotHudView(pybot);
  if (view === null) throw new Error('Expected an AutoPylot HUD view for this story');
  return { view, onPause: noop, onResume: noop, onQuit: noop, onOpenPyBotTab: noop };
}

/** Frames the row at a fixed width: 1280px is the desktop stage, 393px the iPhone 15. */
const atWidth = (px: number) =>
  function WidthFrame(Story: () => React.ReactNode) {
    return (
      <div style={{ width: px, maxWidth: '100%' }} className="bg-background">
        <Story />
      </div>
    );
  };

const meta: Meta<typeof AutoPylotHudRow> = {
  title: '02-Core-Shell-And-Map/AutoPylotHudRow',
  component: AutoPylotHudRow,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof AutoPylotHudRow>;

export const DesktopRunning: Story = {
  args: { model: modelOf(slice('ACTIVE')) },
  decorators: [atWidth(1280)],
};

export const DesktopHolding: Story = {
  args: {
    model: modelOf(
      slice('ACTIVE', {
        memory: { _status: 'Charging solar energy to maintain reserve', _holding: true },
      })
    ),
  },
  decorators: [atWidth(1280)],
};

export const DesktopPaused: Story = {
  args: { model: modelOf(slice('PAUSED')) },
  decorators: [atWidth(1280)],
};

export const DesktopFault: Story = {
  args: {
    model: modelOf(
      slice('FAULT', {
        fault: {
          kind: 'ZeroDivisionError',
          line: 9,
          col: 4,
          message: 'division by zero',
          stack: [],
          memoryKeys: [],
        },
      })
    ),
  },
  decorators: [atWidth(1280)],
};

export const DesktopDone: Story = {
  args: {
    model: modelOf(
      slice('PAUSED', {
        memory: { ...CHARTER_MEMORY, charter: { ...CHARTER_MEMORY.charter, completed: true } },
      })
    ),
  },
  decorators: [atWidth(1280)],
};

export const MobileRunning: Story = {
  args: { model: modelOf(slice('ACTIVE')) },
  decorators: [atWidth(393)],
};

export const MobileHolding: Story = {
  args: {
    model: modelOf(
      slice('ACTIVE', {
        memory: { _status: 'Charging solar energy to maintain reserve', _holding: true },
      })
    ),
  },
  decorators: [atWidth(393)],
};

export const MobilePaused: Story = {
  args: { model: modelOf(slice('PAUSED')) },
  decorators: [atWidth(393)],
};

export const MobileFault: Story = {
  args: {
    model: modelOf(
      slice('FAULT', {
        fault: {
          kind: 'ZeroDivisionError',
          line: 9,
          col: 4,
          message: 'division by zero',
          stack: [],
          memoryKeys: [],
        },
      })
    ),
  },
  decorators: [atWidth(393)],
};

export const MobileDone: Story = {
  args: {
    model: modelOf(
      slice('PAUSED', {
        memory: { ...CHARTER_MEMORY, charter: { ...CHARTER_MEMORY.charter, completed: true } },
      })
    ),
  },
  decorators: [atWidth(393)],
};

/** A minigame stage has no drawer, so the help dialog leaves out "Open PyBot tab". */
export const MinigameStageNoDrawer: Story = {
  args: {
    model: { ...modelOf(slice('ACTIVE')), onOpenPyBotTab: undefined },
  },
  decorators: [atWidth(393)],
};
