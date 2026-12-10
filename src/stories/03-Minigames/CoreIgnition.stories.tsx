import type { Meta, StoryObj } from '@storybook/react';
import { CORE_IGNITION_UI } from '@/minigames/core-ignition/ui/coreIgnitionUi';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta = {
  title: '03-Minigames/Core Ignition',
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          'Core Ignition: hold the reactor in its ignition band until it has banked the burn target inside the window. The d100 roll in the action dock is the text alternative. These stories run it on the real clock or autoplay the oracle.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const FrozenLiveRun: Story = {
  name: '01 Live run (frozen clock)',
  render: () => (
    <CORE_IGNITION_UI.Container
      kind="CORE_IGNITION"
      runKey="story::core-ignition::1"
      dispatch={noop}
      frames={FROZEN_FRAMES}
      bodyName=""
      safety="Safe"
    />
  ),
};

const SANDBOX = sandboxStories('CORE_IGNITION');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
