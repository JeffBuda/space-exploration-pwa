import type { Meta, StoryObj } from '@storybook/react';
import { CARGO_SNAG_UI } from '@/minigames/cargo-snag/ui/cargoSnagUi';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta = {
  title: '03-Minigames/Cargo Snag',
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'Cargo Snag: open three bays of one element before the scan window closes. A Scanner Surge bay adds time. Snag cargo starts the run and Flip a Quark on the Instructions screen is the d100 alternative. These stories run it on the real clock or autoplay the oracle.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const FrozenLiveRun: Story = {
  name: '01 Live run (frozen clock)',
  render: () => (
    <CARGO_SNAG_UI.Container
      kind="CARGO_SNAG"
      runKey="story::cargo-snag::1"
      dispatch={noop}
      frames={FROZEN_FRAMES}
      bodyName=""
      safety="Safe"
    />
  ),
};

const SANDBOX = sandboxStories('CARGO_SNAG');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
