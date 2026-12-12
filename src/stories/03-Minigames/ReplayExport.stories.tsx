import type { Meta, StoryObj } from '@storybook/react';
import landerFixture from '@/minigames/mining-probe-lander/fixtures/oracle-and-idle.json?raw';
import jammerFixture from '@/minigames/signal-jammer/fixtures/oracle-and-idle.json?raw';
import { ReplayExport } from './ReplayExport';

const meta: Meta<typeof ReplayExport> = {
  title: '03-Minigames/Replay an export',
  component: ReplayExport,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          'Paste a minigame log exported from the Debug tab and scrub through its first attempt: the sim is replayed to the chosen step with `replayTo`, the same replay the reducer judges with. Save a useful export under `src/minigames/<game>/fixtures/` and the corpus test keeps it replaying to its recorded verdict.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ReplayExport>;

export const Empty: Story = { name: '01 Empty', args: { initialJson: '' } };

export const SignalJammer: Story = {
  name: '02 Signal Jammer fixture',
  args: { initialJson: jammerFixture },
};

export const MiningProbeLander: Story = {
  name: '03 Mining Probe Lander fixture',
  args: { initialJson: landerFixture },
};

export const NotAnExport: Story = { name: '04 Not an export', args: { initialJson: '{"nope":1}' } };
