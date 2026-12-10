import type { Meta, StoryObj } from '@storybook/react';
import { MINIGAME } from '@/engine/constants';
import { coreIgnitionConfigFor } from '@/minigames/core-ignition/config';
import { CORE_IGNITION_SIM, startGauges } from '@/minigames/core-ignition/sim';
import type { CoreIgnitionSimState, Gauges } from '@/minigames/core-ignition/types';
import { CORE_IGNITION_UI } from '@/minigames/core-ignition/ui/coreIgnitionUi';
import { ReactorCoreVisual } from '@/minigames/core-ignition/ui/ReactorCoreVisual';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };
const STORY_CONFIG = coreIgnitionConfigFor('story::core-ignition::reactor-states');

/** Gauges from whole permille readings, the units the screen is read in. */
function permilleGauges(temp: number, density: number, pressure: number, coil: number): Gauges {
  const units = MINIGAME.STEPS_PER_SECOND;
  return {
    plasmaTemp: temp * units,
    fuelDensity: density * units,
    wallPressure: pressure * units,
    coilHeat: coil * units,
  };
}

function reactorState(
  gauges: Gauges,
  patch: Partial<CoreIgnitionSimState> = {}
): CoreIgnitionSimState {
  return { ...CORE_IGNITION_SIM.init(STORY_CONFIG), gauges, ...patch };
}

const REACTOR_STATES: readonly { readonly name: string; readonly state: CoreIgnitionSimState }[] = [
  { name: 'Standby', state: reactorState(startGauges()) },
  {
    name: 'Net-positive, sustaining',
    state: reactorState(permilleGauges(720, 650, 300, 200), { step: 1200, burnSteps: 240 }),
  },
  {
    name: 'Unstable (wall pressure climbing)',
    state: reactorState(permilleGauges(300, 650, 800, 200), { step: 900 }),
  },
  {
    name: 'Breach',
    state: reactorState(permilleGauges(300, 650, 1000, 200), { mode: 'BREACH', step: 1100 }),
  },
  {
    name: 'Ignition locked',
    state: reactorState(permilleGauges(720, 650, 300, 200), {
      mode: 'WON',
      step: 1500,
      burnSteps: 300,
    }),
  },
];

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

export const ReactorStates: Story = {
  name: '02 Reactor states',
  render: () => (
    <div className="flex flex-col gap-4 p-3">
      {REACTOR_STATES.map(({ name, state }) => (
        <section key={name} className="flex flex-col gap-1.5">
          <p className="text-xs text-muted-foreground">{name}</p>
          <ReactorCoreVisual config={STORY_CONFIG} state={state} />
        </section>
      ))}
    </div>
  ),
};

const SANDBOX = sandboxStories('CORE_IGNITION');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
