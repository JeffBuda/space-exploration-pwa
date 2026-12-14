import type { Meta, StoryObj } from '@storybook/react';
import { SIGNAL_JAMMER_UI } from '@/minigames/signal-jammer/ui/signalJammerUi';
import { SignalJammerScreen } from '@/minigames/signal-jammer/ui/SignalJammerScreen';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta<typeof SignalJammerScreen> = {
  title: '03-Minigames/Signal Jammer',
  component: SignalJammerScreen,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'The Signal Jammer minigame: match the red carrier frequency and amplitude within the tolerance before the window closes. In the live game the run opens on Instructions (Pirate Interception!, with what losing costs) and Flip a Quark there; these stories freeze the chromeless play view so every state is reproducible.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof SignalJammerScreen>;

const BASE = {
  wave: { frequencyHz: 3.2, amplitudePercent: 60 },
  tuning: { frequencyHz: 1, amplitudePercent: 10, engaged: false },
  locks: { frequency: false, amplitude: false },
  remainingSeconds: 10,
  onTune: noop,
  onStep: () => noop,
};

export const FlatStart: Story = {
  name: '01 Flat start',
  render: () => <SignalJammerScreen {...BASE} />,
};

export const FrequencyLocked: Story = {
  name: '02 Frequency locked',
  render: () => (
    <SignalJammerScreen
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
    <SignalJammerScreen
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
