import type { Meta, StoryObj } from '@storybook/react';
import { LANDER_UI } from '@/minigames/mining-probe-lander/ui/landerUi';
import { MiningProbeLanderScreen } from '@/minigames/mining-probe-lander/ui/MiningProbeLanderScreen';
import { landerConfigFor } from '@/minigames/mining-probe-lander/config';
import { LANDER_SIM, landerAltitudeMeters } from '@/minigames/mining-probe-lander/sim';
import type { LanderSimState } from '@/minigames/mining-probe-lander/types';
import type { FrameSource } from '@/lib/frameSource';
import { toTelemetry } from '@/minigames/mining-probe-lander/ui/landerView';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';
import { landerCourse } from '@/minigames/mining-probe-lander/def';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };
const PLANET_KEY = 'story::MINING_PROBE_LANDER::b|planet::1';
const MOON_KEY = 'story::MINING_PROBE_LANDER::b|moon::1';

const meta: Meta<typeof MiningProbeLanderScreen> = {
  title: '03-Minigames/Mining Probe Lander',
  component: MiningProbeLanderScreen,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'The Mining Probe Lander minigame: steer the probe onto a flat pad within the speed limits. The sim runs locally at a fixed 60 Hz step and logs only thruster changes; the reducer replays the log and decides. The d100 roll in the action dock is the text alternative. These stories freeze the run so every state is reproducible.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof MiningProbeLanderScreen>;

function props(key: string, patch: Partial<LanderSimState> = {}) {
  const config = landerConfigFor(key);
  const state: LanderSimState = { ...LANDER_SIM.init(config), ...patch };
  return {
    bodyName: 'Landau c-1',
    config,
    state,
    telemetry: toTelemetry(state, landerAltitudeMeters(config, state), config.flightSteps),
    thrust: { left: 0, right: 0, up: 0 },
    onStep: () => noop,
    onLaunch: noop,
    onHold: noop,
  } as const;
}

export const Briefing: Story = {
  name: '01 Briefing (planet)',
  render: () => <MiningProbeLanderScreen {...props(PLANET_KEY)} stage="ready" />,
};

export const MoonBriefing: Story = {
  name: '02 Briefing (moon)',
  render: () => <MiningProbeLanderScreen {...props(MOON_KEY)} stage="ready" />,
};

export const Burning: Story = {
  name: '03 Main thruster burning',
  render: () => (
    <MiningProbeLanderScreen
      {...props(PLANET_KEY, { up: 1, vy: 9000, fuel: 62_000 })}
      thrust={{ left: 0, right: 0, up: 1 }}
      stage="playing"
    />
  ),
};

export const Landed: Story = {
  name: '04 Landed',
  render: () => (
    <MiningProbeLanderScreen
      {...props(PLANET_KEY, { mode: 'LANDED', vy: 3000, vx: 800 })}
      stage="done"
    />
  ),
};

export const Crashed: Story = {
  name: '05 Crashed',
  render: () => (
    <MiningProbeLanderScreen
      {...props(MOON_KEY, { mode: 'CRASHED_IMPACT', vy: 21_000 })}
      stage="done"
    />
  ),
};

export const FrozenLiveRun: Story = {
  name: '06 Live run (frozen clock)',
  render: () => (
    <LANDER_UI.Container
      kind="MINING_PROBE_LANDER"
      runKey={PLANET_KEY}
      bodyName="Landau c-1"
      dispatch={noop}
      frames={FROZEN_FRAMES}
    />
  ),
};

const SANDBOX = sandboxStories('MINING_PROBE_LANDER', {
  course: landerCourse({ kind: 'moon' }),
  bodyName: 'Landau c-1',
});
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
