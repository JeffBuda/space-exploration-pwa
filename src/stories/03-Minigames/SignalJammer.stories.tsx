import type { Meta, StoryObj } from '@storybook/react';
import { SIGNAL_JAMMER_UI } from '@/minigames/signal-jammer/ui/signalJammerUi';
import { PirateScreen } from '@/minigames/signal-jammer/ui/PirateScreen';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta<typeof PirateScreen> = {
  title: '03-Minigames/Signal Jammer',
  component: PirateScreen,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          'The Signal Jammer minigame: match the red carrier frequency and amplitude within the tolerance before the window closes. The sim runs locally at a fixed 60 Hz step and logs its inputs; the reducer replays the log and decides. These stories freeze the run so every state is reproducible.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof PirateScreen>;

const BASE = {
  wave: { frequencyHz: 3.2, amplitudePercent: 60 },
  tuning: { frequencyHz: 1, amplitudePercent: 10, engaged: false },
  locks: { frequency: false, amplitude: false },
  remainingSeconds: 10,
  stakes: 'Lose 2 × Gold — half of your most valuable stack',
  onTune: noop,
  onStep: () => noop,
};

export const FlatStart: Story = {
  name: '01 Flat start',
  render: () => <PirateScreen {...BASE} />,
};

export const FrequencyLocked: Story = {
  name: '02 Frequency locked',
  render: () => (
    <PirateScreen
      {...BASE}
      tuning={{ frequencyHz: 3.3, amplitudePercent: 40, engaged: true }}
      locks={{ frequency: true, amplitude: false }}
      remainingSeconds={6.4}
    />
  ),
};

export const LastSeconds: Story = {
  name: '03 Last seconds',
  render: () => (
    <PirateScreen
      {...BASE}
      tuning={{ frequencyHz: 2.5, amplitudePercent: 80, engaged: true }}
      remainingSeconds={2}
    />
  ),
};

export const FrozenLiveRun: Story = {
  name: '04 Live run (frozen clock)',
  render: () => (
    <SIGNAL_JAMMER_UI.Container
      kind="SIGNAL_JAMMER"
      runKey="story::jammer::1"
      stakes="Empty hold: −5 EN"
      dispatch={noop}
      frames={FROZEN_FRAMES}
      bodyName=""
      safety="Safe"
    />
  ),
};

const SANDBOX = sandboxStories('SIGNAL_JAMMER');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
