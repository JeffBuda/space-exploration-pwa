import type { Meta, StoryObj } from '@storybook/react';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { PASSWORD_HAXR_SIM as sim } from '@/minigames/password-haxr/sim';
import type { HaxrConfig, HaxrSimState } from '@/minigames/password-haxr/types';
import { PasswordHaxrScreen } from '@/minigames/password-haxr/ui/PasswordHaxrScreen';
import { PASSWORD_HAXR_UI } from '@/minigames/password-haxr/ui/passwordHaxrUi';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta<typeof PasswordHaxrScreen> = {
  title: '03-Minigames/Password Haxr',
  component: PasswordHaxrScreen,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          'Password Haxr: crack a six-letter cipher one slot at a time, left to right, before its time to live runs out. A hit locks the slot; a miss rules the letter out for it. The d100 roll in the action dock is the text alternative. The sim runs locally at a fixed 60 Hz step and logs its guesses; the reducer replays the log and decides. The first stories freeze the run so every state is reproducible; Playable and Autoplay (oracle) run the real game.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof PasswordHaxrScreen>;

const CONFIG: HaxrConfig = { code: [7, 0, 2, 10, 4, 17], timeLimitSeconds: 40 };

const run = (guesses: readonly number[], idleSteps = 0): HaxrSimState =>
  Array.from({ length: idleSteps }).reduce<HaxrSimState>(
    (state) => sim.step(CONFIG, state, null),
    guesses.reduce<HaxrSimState>(
      (state, letter) => sim.step(CONFIG, state, { letter }),
      sim.init(CONFIG)
    )
  );

const BASE = { config: CONFIG, stage: 'playing' as const, onStart: noop, onGuess: noop };

export const Briefing: Story = {
  name: '01 Briefing',
  render: () => <PasswordHaxrScreen {...BASE} stage="ready" state={run([])} />,
};

export const FreshCipher: Story = {
  name: '02 Fresh cipher',
  render: () => <PasswordHaxrScreen {...BASE} state={run([], 30)} />,
};

export const MidBreach: Story = {
  name: '03 Mid breach',
  render: () => <PasswordHaxrScreen {...BASE} state={run([0, 7, 1, 0, 25, 3, 5], 600)} />,
};

export const LastSeconds: Story = {
  name: '04 Last seconds',
  render: () => <PasswordHaxrScreen {...BASE} state={run([7, 0, 2], 2100)} />,
};

export const Breached: Story = {
  name: '05 Breached',
  render: () => <PasswordHaxrScreen {...BASE} stage="done" state={run(CONFIG.code, 0)} />,
};

export const Expired: Story = {
  name: '06 Expired',
  render: () => <PasswordHaxrScreen {...BASE} stage="done" state={run([7, 0, 2], 2400)} />,
};

export const FrozenLiveRun: Story = {
  name: '09 Live run (frozen clock)',
  render: () => (
    <PASSWORD_HAXR_UI.Container
      kind="PASSWORD_HAXR"
      runKey="story::password-haxr::1"
      dispatch={noop}
      frames={FROZEN_FRAMES}
      bodyName=""
      safety="Safe"
    />
  ),
};

const SANDBOX = sandboxStories('PASSWORD_HAXR');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
