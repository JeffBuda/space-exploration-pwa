import type { Meta, StoryObj } from '@storybook/react';
import { GameLogViewer } from '@/components/elements/GameLogViewer';
import { createLogNames, type LogTransition } from '@/components/elements/logRows';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameAction } from '@/engine/gameStateMachine.types';
import { reduceLogged } from '@/game/gameReducer';
import { noop } from '@/lib/noop';

const ACTIONS: readonly GameAction[] = [
  { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } },
  { type: 'ENTER_MARKET' },
  { type: 'LEAVE_MARKET' },
  { type: 'UNDOCK_TO_ORBIT' },
];

const START = createInitialGameState('story-seed');

/** A real engine run, stamped with simulated seconds, as the IDE's Log pane receives it. */
function engineTransitions(): readonly LogTransition[] {
  const run = ACTIONS.reduce<{
    readonly state: ReturnType<typeof createInitialGameState>;
    readonly entries: readonly LogTransition[];
  }>(
    (acc, action, index) => {
      const { state, entry } = reduceLogged(acc.state, action, () => (index + 1) * 1_000);
      return { state, entries: entry === null ? acc.entries : [...acc.entries, entry] };
    },
    { state: START, entries: [] }
  );
  return run.entries;
}

const meta: Meta<typeof GameLogViewer> = {
  title: '00-Elemental-UI/GameLogViewer',
  component: GameLogViewer,
  tags: ['autodocs'],
  args: {
    transitions: engineTransitions(),
    names: createLogNames(START.universeNodes, START.universeBodies),
    formatTimestamp: (ms: number) => `T+${String(ms / 1000)}s`,
    onCopy: noop,
  },
};

export default meta;
type Story = StoryObj<typeof GameLogViewer>;

export const _01_EngineRun: Story = { name: '01_EngineRun' };

export const _02_Empty: Story = { name: '02_Empty', args: { transitions: [] } };

export const _03_ExtraFilter: Story = {
  name: '03_ExtraFilter',
  args: {
    extraFilters: [
      {
        value: 'pythonvm',
        label: 'PythonVM',
        content: <p className="p-2 text-label">Trial run: ok · 469 instructions</p>,
        copyText: 'Trial run: ok · 469 instructions',
      },
    ],
  },
};
