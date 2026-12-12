import type { StoryObj } from '@storybook/react';
import type { MinigameKind } from '@/engine/minigames/minigame.types';
import type { ParamSpec } from '@/engine/minigames/params';
import { MINIGAME_DEFS } from '@/minigames';
import { SandboxHarness } from './SandboxHarness';
import type { SandboxArgs, SandboxStoryOptions } from './sandboxTypes';

const DEFAULT_SEED = 'story';

function controlsOf(specs: readonly ParamSpec[]) {
  return Object.fromEntries(
    specs.map((spec) => [
      spec.id,
      {
        name: spec.label,
        description: `${spec.effect} (${spec.unit})`,
        control: { type: 'range', min: spec.min, max: spec.max, step: 1 },
      },
    ])
  );
}

function clickAutoplay(canvasElement: HTMLElement): void {
  const button = Array.from(canvasElement.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === 'Autoplay (oracle)'
  );
  button?.click();
}

/**
 * The stories every game gets from its def: `Playable` (the real clock, a seed, and one control per
 * parameter) and `Autoplay (oracle)` (the same run, with the oracle's log judged at once). Set args
 * from the URL: `iframe.html?id=<story id>&args=seed:abc;gravityPercent:150`.
 */
export function sandboxStories(kind: MinigameKind, options: SandboxStoryOptions = {}) {
  const { params } = MINIGAME_DEFS[kind];
  const args: SandboxArgs = {
    seed: DEFAULT_SEED,
    ...Object.fromEntries(params.map((spec) => [spec.id, spec.default])),
  };
  const argTypes = { seed: { control: 'text' }, ...controlsOf(params) };
  const render: NonNullable<StoryObj<SandboxArgs>['render']> = (current) => (
    <SandboxHarness kind={kind} args={current} options={options} />
  );
  const playable: StoryObj<SandboxArgs> = { name: '07 Playable', args, argTypes, render };
  const autoplay: StoryObj<SandboxArgs> = {
    name: '08 Autoplay (oracle)',
    args,
    argTypes,
    render,
    play: ({ canvasElement }) => {
      clickAutoplay(canvasElement);
    },
  };
  return { playable, autoplay };
}
