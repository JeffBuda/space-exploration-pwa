import type { Meta, StoryObj } from '@storybook/react';
import { capitalEncounterConfigFor } from '@/minigames/capital-encounter/config';
import { ENEMY_CLASSES, HULL_TARGET } from '@/minigames/capital-encounter/constants';
import { CAPITAL_ENCOUNTER_SIM, makeOrders } from '@/minigames/capital-encounter/sim';
import { BattleLane } from '@/minigames/capital-encounter/ui/BattleLane';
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

const AIM_NAMES = ['Shields', 'Beam', 'Missiles', 'Drive', 'Hull'] as const;
const GALLERY_AIMS: readonly number[] = [HULL_TARGET, 0, 1, 2];

interface LaneArgs {
  readonly enemyClass: number;
  /** The enemy part your shot is aimed at: 0 shields, 1 beam, 2 missiles, 4 hull. */
  readonly aim: number;
  /** Turns already fought, with a steady salvo each, so missiles and damage show. */
  readonly turns: number;
}

/** The lane after a few turns of a steady fight, so the missile blips and part conditions show. */
function fightAfter(args: LaneArgs) {
  const config = capitalEncounterConfigFor('story::lane::1', { enemyClass: args.enemyClass });
  const orders = makeOrders({ shield: 3, beam: 4, missile: 3, target: args.aim });
  let state = CAPITAL_ENCOUNTER_SIM.init(config);
  for (let turn = 0; turn < args.turns; turn += 1) {
    state = CAPITAL_ENCOUNTER_SIM.step(config, state, orders);
  }
  return { config, state, orders };
}

function LaneCard({ args, title }: { readonly args: LaneArgs; readonly title: string }) {
  const { config, state, orders } = fightAfter(args);
  return (
    <figure className="m-0 rounded-xl border border-border bg-muted/20 p-2">
      <figcaption className="text-xs text-muted-foreground">{title}</figcaption>
      <BattleLane config={config} state={state} orders={orders} aimed={args.aim} />
    </figure>
  );
}

export const CombatLane: StoryObj<LaneArgs> = {
  name: '02 Combat lane',
  args: { enemyClass: 1, aim: 2, turns: 2 },
  argTypes: {
    enemyClass: { control: { type: 'range', min: 0, max: ENEMY_CLASSES.length - 1, step: 1 } },
    aim: { control: { type: 'select' }, options: [0, 1, 2, 4] },
    turns: { control: { type: 'range', min: 0, max: 6, step: 1 } },
  },
  render: (args) => (
    <div className="mx-auto max-w-md p-3">
      <LaneCard
        args={args}
        title={`${ENEMY_CLASSES[args.enemyClass].name}: aimed at ${AIM_NAMES[args.aim]}`}
      />
    </div>
  ),
};

export const HullGallery: StoryObj = {
  name: '03 Hull gallery (every class)',
  render: () => (
    <div className="mx-auto grid max-w-3xl grid-cols-1 gap-3 p-3 sm:grid-cols-2">
      {ENEMY_CLASSES.map((cls, index) => (
        <LaneCard
          key={cls.name}
          args={{ enemyClass: index, aim: GALLERY_AIMS[index % GALLERY_AIMS.length], turns: 1 }}
          title={`${cls.name}: aimed at ${AIM_NAMES[GALLERY_AIMS[index % GALLERY_AIMS.length]]}`}
        />
      ))}
    </div>
  ),
};

const SANDBOX = sandboxStories('CAPITAL_ENCOUNTER');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
