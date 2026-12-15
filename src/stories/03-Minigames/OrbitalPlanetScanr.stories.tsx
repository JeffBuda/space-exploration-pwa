import type { Meta, StoryObj } from '@storybook/react';
import { ORBITAL_PLANET_SCANR_UI } from '@/minigames/orbital-planet-scanr/ui/orbitalPlanetScanrUi';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta = {
  title: '03-Minigames/Orbital Planet Scanr',
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'Orbital Planet Scanr: tap Scan to sharpen a pixelated planet to full resolution inside 10 seconds. Space and Enter also scan. Scan starts the run and Flip a Quark on the Instructions screen is the d100 alternative. These stories run it on the real clock or autoplay the oracle.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const FrozenLiveRun: Story = {
  name: '01 Live run (frozen clock)',
  render: () => (
    <ORBITAL_PLANET_SCANR_UI.Container
      kind="ORBITAL_PLANET_SCANR"
      runKey="story::orbital-planet-scanr::1"
      dispatch={noop}
      frames={FROZEN_FRAMES}
      bodyName=""
      safety="Safe"
    />
  ),
};

const SANDBOX = sandboxStories('ORBITAL_PLANET_SCANR');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
