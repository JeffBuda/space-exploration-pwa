import type { Meta, StoryObj } from '@storybook/react';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { SOLDIERING_CIRCUIT_UI } from '@/minigames/soldiering-circuit/ui/soldieringCircuitUi';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta = {
  title: '03-Minigames/Soldiering',
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'Soldiering: swing the junctions so the signal reaches SINK before the window closes, and keep it off FAULT_GND. Each seed is a different circuit, and the Junctions slider sets how many gates it has. Start Routing starts the run and Flip a Quark on the Instructions screen is the d100 alternative. These stories run it on the real clock or autoplay the oracle.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const FrozenLiveRun: Story = {
  name: '01 Live run (frozen clock)',
  render: () => (
    <SOLDIERING_CIRCUIT_UI.Container
      kind="SOLDIERING_CIRCUIT"
      runKey="story::soldiering-circuit::1"
      dispatch={noop}
      frames={FROZEN_FRAMES}
      bodyName=""
      safety="Safe"
    />
  ),
};

const SANDBOX = sandboxStories('SOLDIERING_CIRCUIT');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
