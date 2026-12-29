import type { Meta, StoryObj } from '@storybook/react';
import { CAPITAL_ENCOUNTER_UI } from '@/minigames/capital-encounter/ui/capitalEncounterUi';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta = {
  title: '03-Minigames/Capital Encounter',
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'Capital Encounter: an untimed, turn-based duel with an enemy capital ship. Split a 10 EN reactor between shields, beams and missiles, aim at a system or the hull, and fire. These stories run it on the real clock or autoplay the oracle.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const FrozenLiveRun: Story = {
  name: '01 Live run (frozen clock)',
  render: () => (
    <CAPITAL_ENCOUNTER_UI.Container
      kind="CAPITAL_ENCOUNTER"
      runKey="story::capital-encounter::1"
      dispatch={noop}
      frames={FROZEN_FRAMES}
      bodyName=""
    />
  ),
};

const SANDBOX = sandboxStories('CAPITAL_ENCOUNTER');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
