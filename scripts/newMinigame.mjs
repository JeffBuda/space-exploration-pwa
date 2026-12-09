#!/usr/bin/env node
/**
 * `npm run new:minigame -- <ID> ["Title"]` scaffolds a playable minigame (a tap-the-beacon starter)
 * with its slice, tests, story and brief, adds it to the three places that list games, records
 * its fixture and the golden hash, and adds the decision row. The result passes
 * `npm run minigames:check` with no hand edit; replace the starter rules with the real game.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ID_PATTERN = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/;

const words = (id) => id.toLowerCase().split('_');
const pascal = (id) =>
  words(id)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('');

export function namesFor(id, title) {
  if (!ID_PATTERN.test(id)) {
    throw new Error(`"${id}" is not an id: use UPPER_SNAKE_CASE with at least two words`);
  }
  const P = pascal(id);
  return {
    ID: id,
    SLUG: words(id).join('-'),
    P,
    c: P[0].toLowerCase() + P.slice(1),
    TITLE:
      title ??
      words(id)
        .map((word) => word[0].toUpperCase() + word.slice(1))
        .join(' '),
  };
}

const fill = (template, names) =>
  template
    .replaceAll('__ID__', names.ID)
    .replaceAll('__SLUG__', names.SLUG)
    .replaceAll('__P__', names.P)
    .replaceAll('__c__', names.c)
    .replaceAll('__TITLE__', names.TITLE);

const TEMPLATES = {
  'constants.ts': `/** __TITLE__: tap the beacon __ID__.TAPS_NEEDED times before the window closes. */
export const __ID__ = {
  DURATION_SECONDS: 6,
  TAPS_NEEDED: 4,
  /** The shortest gap between two taps that both count, in steps; a seeded draw between these. */
  GAP_STEPS: { MIN: 6, MAX: 18 },
  /** A d100 skip roll at or above this wins. */
  D100_SUCCESS_THRESHOLD: 50,
} as const;
`,
  'types.ts': `/** Leaf types for __TITLE__. */

export interface __P__Config {
  readonly tapsNeeded: number;
  /** A tap sooner than this after the last counted one is ignored. */
  readonly gapSteps: number;
}

export type __P__Mode = 'PLAYING' | 'WON' | 'TIMED_OUT';

export interface __P__SimState {
  readonly mode: __P__Mode;
  /** Fixed steps run so far. */
  readonly step: number;
  readonly taps: number;
  /** The first step at which a tap counts again. */
  readonly readyAt: number;
}

export type __P__Input = 'TAP';
`,
  'params.ts': `import type { ParamSpec } from '@/engine/minigames/params';
import { __ID__ } from './constants';

export const __ID___PARAMS: readonly ParamSpec[] = [
  {
    id: 'tapsNeeded',
    label: 'Taps needed',
    unit: 'taps',
    min: 1,
    max: 8,
    default: __ID__.TAPS_NEEDED,
    effect: 'A higher value asks for more taps inside the same window.',
  },
];
`,
  'config.ts': `/** __TITLE__'s seeded config: how long the beacon needs between taps. */
import { createScopedRng, randomIntInclusive } from '@/engine/codexNaming';
import { resolveParams } from '@/engine/minigames/params';
import type { Params } from '@/engine/minigames/minigame.types';
import { __ID__ } from './constants';
import { __ID___PARAMS } from './params';
import type { __P__Config } from './types';

const GAP_SALT = 701;
const DEFAULT_PARAMS = resolveParams(__ID___PARAMS);

/** The config of the attempt identified by \`key\`, under \`params\` (the defaults when absent). */
export function __c__ConfigFor(key: string, params: Params = DEFAULT_PARAMS): __P__Config {
  const rng = createScopedRng(key, GAP_SALT);
  return {
    tapsNeeded: resolveParams(__ID___PARAMS, params).tapsNeeded,
    gapSteps: randomIntInclusive(rng, __ID__.GAP_STEPS.MIN, __ID__.GAP_STEPS.MAX),
  };
}
`,
  'sim.ts': `/**
 * __TITLE__ as an extended state machine. Modes: PLAYING, then WON (enough taps) or TIMED_OUT
 * (the window closed). Integer-only, so every engine agrees.
 */
import { MINIGAME } from '@/engine/constants';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import { __ID__ } from './constants';
import type { __P__Config, __P__Input, __P__SimState } from './types';

export const __ID___MAX_STEPS = __ID__.DURATION_SECONDS * MINIGAME.STEPS_PER_SECOND;

function stepPlaying(
  config: __P__Config,
  state: __P__SimState,
  input: __P__Input | null
): __P__SimState {
  const counted = input !== null && state.step >= state.readyAt;
  const taps = state.taps + (counted ? 1 : 0);
  const readyAt = counted ? state.step + config.gapSteps : state.readyAt;
  const step = state.step + 1;
  if (taps >= config.tapsNeeded) return { mode: 'WON', step, taps, readyAt };
  if (step >= __ID___MAX_STEPS) return { mode: 'TIMED_OUT', step, taps, readyAt };
  return { mode: 'PLAYING', step, taps, readyAt };
}

function step__P__(
  config: __P__Config,
  state: __P__SimState,
  input: __P__Input | null
): __P__SimState {
  switch (state.mode) {
    case 'PLAYING':
      return stepPlaying(config, state, input);
    case 'WON':
    case 'TIMED_OUT':
      return state;
  }
}

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'PLAYING', to: 'PLAYING', on: 'step' },
  { from: 'PLAYING', to: 'WON', on: 'enough taps' },
  { from: 'PLAYING', to: 'TIMED_OUT', on: 'window closed' },
];

export const __ID___SIM: MinigameSim<__P__Config, __P__SimState, __P__Input> = {
  maxSteps: __ID___MAX_STEPS,
  inputBudget: { maxEvents: MINIGAME.MAX_LOG_EVENTS, arity: 1 },
  transitions: TRANSITIONS,
  init: () => ({ mode: 'PLAYING', step: 0, taps: 0, readyAt: 0 }),
  step: step__P__,
  isTerminal: (state) => state.mode !== 'PLAYING',
  isWin: (state) => state.mode === 'WON',
  decodeInput: (raw) => (raw.length === 1 && raw[0] === 1 ? 'TAP' : null),
  encodeInput: () => [1],
};
`,
  'def.ts': `/** __TITLE__'s binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { __c__ConfigFor } from './config';
import { __ID__ } from './constants';
import { __ID___PARAMS } from './params';
import { __ID___SIM } from './sim';

/** Until the game answers a trigger, the debug tools start it from the star system hub. */
const __c__Startable = (state: GameState): boolean => state.gamePhase === 'STAR_SYSTEM_HUB';

export const __ID___BINDING = bindMinigame({
  kind: '__ID__',
  phase: 'MINIGAME',
  assistThreshold: __ID__.D100_SUCCESS_THRESHOLD,
  archetype: 'ACTIVITY',
  simRevision: 1,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: __c__Startable,
  sim: __ID___SIM,
  params: __ID___PARAMS,
  configFor: __c__ConfigFor,
  solve: (config) =>
    Array.from({ length: config.tapsNeeded }, (_, tap) => ({
      step: tap * config.gapSteps,
      input: 'TAP' as const,
    })),
  outcomes: {
    win: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
    lose: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
  },
  presentation: {
    title: '__TITLE__',
    log: {
      category: 'exploration',
      entered: '__TITLE__ began',
      won: '__TITLE__ succeeded',
      lost: '__TITLE__ failed',
      assistWon: 'it went your way',
      assistLost: 'it did not go your way',
    },
  },
});
`,
  'sim.test.ts': `import { describe, expect, it } from 'vitest';
import { __c__ConfigFor } from './config';
import { __ID___MAX_STEPS, __ID___SIM as sim } from './sim';
import type { __P__Config, __P__SimState } from './types';

const config: __P__Config = { tapsNeeded: 2, gapSteps: 10 };

function run(taps: readonly number[], steps: number): __P__SimState {
  return Array.from({ length: steps }).reduce<__P__SimState>(
    (state, _, step) => sim.step(config, state, taps.includes(step) ? 'TAP' : null),
    sim.init(config)
  );
}

describe('__TITLE__ sim', () => {
  it('starts playing with no taps', () => {
    expect(sim.init(config)).toEqual({ mode: 'PLAYING', step: 0, taps: 0, readyAt: 0 });
  });

  it('wins on the last needed tap', () => {
    expect(run([0, 10], 11)).toMatchObject({ mode: 'WON', taps: 2 });
  });

  it('ignores a tap that comes before the gap has passed', () => {
    expect(run([0, 5], 11)).toMatchObject({ mode: 'PLAYING', taps: 1 });
  });

  it('times out when the window closes', () => {
    expect(run([], __ID___MAX_STEPS)).toMatchObject({ mode: 'TIMED_OUT', taps: 0 });
  });

  it('stays put once it has ended', () => {
    const won = run([0, 10], 11);
    expect(sim.step(config, won, 'TAP')).toBe(won);
  });

  it('decodes only a tap', () => {
    expect(sim.decodeInput([1])).toBe('TAP');
    expect([sim.decodeInput([2]), sim.decodeInput([]), sim.decodeInput([1, 1])]).toEqual([
      null,
      null,
      null,
    ]);
    expect(sim.encodeInput('TAP')).toEqual([1]);
  });

  it('seeds the gap from the key, and the taps needed from the params', () => {
    expect(__c__ConfigFor('a')).toEqual(__c__ConfigFor('a'));
    expect(__c__ConfigFor('a', { tapsNeeded: 7 }).tapsNeeded).toBe(7);
  });
});
`,
  'ui/__c__Ui.ts': `import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { __c__ConfigFor } from '../config';
import { __ID__ } from '../constants';
import { __ID___SIM } from '../sim';
import type { __P__Config, __P__Input, __P__SimState } from '../types';
import { __P__HostView } from './__P__HostView';
import { use__P__Controls, type __P__Controls } from './use__P__Controls';

const VIEW: MinigameView<__P__Config, __P__SimState, __P__Input, __P__Controls> = {
  sim: __ID___SIM,
  configFor: (key, params) => __c__ConfigFor(key, params),
  useControls: use__P__Controls,
  View: __P__HostView,
};

/** __TITLE__ on the host: the tap button, and the d100 skip in the dock. */
export const __ID___UI = createMinigameUi(VIEW, {
  roll: \`Roll d100 instead (\${__ID__.D100_SUCCESS_THRESHOLD}+ wins)\`,
});
`,
  'ui/use__P__Controls.ts': `import { useCallback } from 'react';

export interface __P__Controls {
  readonly onTap: () => void;
}

/** The tap button: each press is logged as one input for the next step. */
export function use__P__Controls(input: (raw: readonly number[]) => void): __P__Controls {
  const onTap = useCallback(() => {
    input([1]);
  }, [input]);
  return { onTap };
}
`,
  'ui/__P__HostView.tsx': `import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { MINIGAME } from '@/engine/constants';
import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import { __ID___MAX_STEPS } from '../sim';
import type { __P__Config, __P__SimState } from '../types';
import type { __P__Controls } from './use__P__Controls';

/** __TITLE__ over the host's run: the tap count, the time left and the tap button. */
export function __P__HostView({
  config,
  state,
  controls,
}: MinigameViewProps<__P__Config, __P__SimState, __P__Controls>) {
  const seconds = Math.ceil((__ID___MAX_STEPS - state.step) / MINIGAME.STEPS_PER_SECOND);
  return (
    <div className="flex flex-col gap-4 p-4">
      <p aria-live="polite" className="text-sm font-bold">
        {\`Taps \${String(state.taps)} of \${String(config.tapsNeeded)}\`}
      </p>
      <ProgressMeter
        value={(state.taps * 100) / config.tapsNeeded}
        ariaLabel="Taps toward the goal"
      />
      <p className="text-label text-muted-foreground">{\`\${String(seconds)} s left\`}</p>
      <ActionButton onClick={controls.onTap}>Tap the beacon</ActionButton>
    </div>
  );
}
`,
  'ui/__c__Ui.test.tsx': `import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { createFakeFrames } from '@/test/fakeFrames';
import { __ID___UI } from './__c__Ui';

const FRAME_MS = 17;

function setup() {
  const frames = createFakeFrames();
  const dispatch = vi.fn<GameDispatch>();
  render(
    <__ID___UI.Container
      kind="__ID__"
      runKey="container::__SLUG__::1"
      dispatch={dispatch}
      frames={frames}
      bodyName=""
      safety="Safe"
    />
  );
  const play = (count: number) =>
    act(() => {
      for (let i = 0; i <= count; i += 1) frames.emit(i * FRAME_MS);
    });
  return { dispatch, play };
}

describe('__TITLE__ on the host', () => {
  it('shows the goal before the first frame', () => {
    setup();
    expect(screen.getByText(/^Taps 0 of/)).toBeInTheDocument();
  });

  it('counts a tap once the clock runs', () => {
    const { play } = setup();
    play(2);
    fireEvent.click(screen.getByRole('button', { name: 'Tap the beacon' }));
    play(4);
    expect(screen.getByText(/^Taps 1 of/)).toBeInTheDocument();
  });

  it('submits the log when the window closes with no taps', () => {
    const { dispatch, play } = setup();
    play(400);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'MINIGAME_SUBMIT' }));
  });

  it('offers the d100 skip in its dock', () => {
    render(<__ID___UI.Dock onAcceptD100Roll={vi.fn()} onAbort={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Roll d100 instead/ })).toBeInTheDocument();
  });
});
`,
};

const STORY = `import type { Meta, StoryObj } from '@storybook/react';
import { __ID___UI } from '@/minigames/__SLUG__/ui/__c__Ui';
import type { FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import { sandboxStories } from './minigameSandboxStories';

const FROZEN_FRAMES: FrameSource = { subscribe: () => noop };

const meta: Meta = {
  title: '03-Minigames/__TITLE__',
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '__TITLE__: tap the beacon enough times before the window closes. The d100 roll in the action dock is the text alternative. These stories run it on the real clock or autoplay the oracle.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const FrozenLiveRun: Story = {
  name: '01 Live run (frozen clock)',
  render: () => (
    <__ID___UI.Container
      kind="__ID__"
      runKey="story::__SLUG__::1"
      dispatch={noop}
      frames={FROZEN_FRAMES}
      bodyName=""
      safety="Safe"
    />
  ),
};

const SANDBOX = sandboxStories('__ID__');
export const Playable = SANDBOX.playable;
export const AutoplayOracle = SANDBOX.autoplay;
`;

const BRIEF = `---
id: __ID__
archetype: ACTIVITY
trigger: none
assistThreshold: 50
maxSteps: 360
inputBudget: 2048
win: Returns the ship to the star system hub.
lose: Returns the ship to the star system hub.
---

## Idea

Starter game from the generator: tap the beacon the needed number of times before the six-second window closes. Replace this paragraph with what the player does and why it is fun for 30 seconds.

## Input

One tap on the button logs one input event, \`[1]\`, for the next step. A tap sooner than the seeded gap after the last counted one is ignored.

## Win and lose

Enough counted taps win; the window closing loses. Either way the ship returns to the star system hub. Replace this with the real consequence in the economy or route.

## Assist

The d100 alternative is in the action dock from the first frame and costs nothing; a roll of 50 or more wins.

## Accessibility statement

The tap button is a real button, reachable by keyboard and screen reader. The tap count is a polite live region that changes only when a tap counts; the time left changes once a second. The starter has no motion.

## Tuning

- \`tapsNeeded\`: default 4, minimum 1, maximum 8.
`;

export function renderGame(names) {
  const files = Object.fromEntries(
    Object.entries(TEMPLATES).map(([path, text]) => [
      `src/minigames/${names.SLUG}/${fill(path, names)}`,
      fill(text, names),
    ])
  );
  files[`src/stories/03-Minigames/${names.P}.stories.tsx`] = fill(STORY, names);
  files[`docs/minigames/briefs/${names.ID}.md`] = fill(BRIEF, names);
  return files;
}

const once = (source, anchor, insert, where) => {
  if (!source.includes(anchor)) throw new Error(`cannot find "${anchor}" to register the game`);
  return source.replace(anchor, where === 'before' ? `${insert}${anchor}` : `${anchor}${insert}`);
};

/** The kind union with `id` added. */
export function addKind(source, id) {
  return source.replace(/export type MinigameKind = ([^;]+);/, (_, union) => {
    return `export type MinigameKind = ${union} | '${id}';`;
  });
}

/** The game list with the game's binding added. */
export function addToList(source, names) {
  const withImport = once(
    source,
    '\nexport const MINIGAME_DEFS',
    `import { ${names.ID}_BINDING } from '@/minigames/${names.SLUG}/def';\n`,
    'before'
  );
  return withImport.replace(
    /(MINIGAME_DEFS[^{]*\{\n[\s\S]*?)(\n\};)/,
    `$1\n  ${names.ID}: ${names.ID}_BINDING,$2`
  );
}

/** The UI list with the game's UI added. */
export function addToUiList(source, names) {
  const withImport = once(
    source,
    '\nexport { describeLostLanding }',
    `import { ${names.ID}_UI } from '@/minigames/${names.SLUG}/ui/${names.c}Ui';\n`,
    'before'
  );
  return withImport.replace(
    /(MINIGAME_UIS[^{]*\{\n[\s\S]*?)(\n\};)/,
    `$1\n  ${names.ID}: ${names.ID}_UI,$2`
  );
}

/** The decision log with a row for the new golden hash. */
export function addDecisionRow(source, names, date) {
  const rows = [...source.matchAll(/^\| D-(\d+) /gm)].map((match) => Number(match[1]));
  const next = `D-${String(Math.max(...rows) + 1).padStart(3, '0')}`;
  const row = `| ${next} | ${date} | The minigame golden hash was re-recorded because ${names.TITLE} (${names.ID}) joined the list. | A new game adds its verdicts to the probe set, so the hash changes once, by design. |`;
  return source.endsWith('\n') ? `${source}${row}\n` : `${source}\n${row}\n`;
}

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

const LOCAL_BINS = {
  vitest: 'node_modules/vitest/vitest.mjs',
  prettier: 'node_modules/prettier/bin/prettier.cjs',
};

/** Runs an installed dev tool with the current Node, never through a PATH lookup. */
function npx([tool, ...args], env = {}) {
  const result = spawnSync(process.execPath, [resolve(LOCAL_BINS[tool]), ...args], {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) throw new Error(`${tool} ${args.join(' ')} failed`);
}

function main(argv) {
  const [id, title] = argv;
  if (!id) throw new Error('usage: npm run new:minigame -- <ID> ["Title"]');
  const names = namesFor(id, title);
  const files = renderGame(names);
  const clash = Object.keys(files).filter((path) => existsSync(path));
  if (clash.length > 0) throw new Error(`already exists: ${clash.join(', ')}`);
  Object.entries(files).forEach(([path, text]) => {
    write(path, text);
  });
  const edit = (path, change) => {
    write(path, change(read(path)));
  };
  edit('src/engine/minigames/minigame.types.ts', (source) => addKind(source, id));
  edit('src/minigames/index.ts', (source) => addToList(source, names));
  edit('src/minigames/ui.index.ts', (source) => addToUiList(source, names));
  npx(['vitest', 'run', 'src/minigames/fixtures.record.test.ts'], { RECORD_FIXTURE: id });
  npx(['vitest', 'run', 'src/lib/minigameGolden.test.ts'], { UPDATE_GOLDEN: '1' });
  npx(['vitest', 'run', 'src/minigames/index.test.ts'], { UPDATE_DOCS: '1' });
  edit('docs/starbot/DECISIONS.md', (source) =>
    addDecisionRow(source, names, new Date().toISOString().slice(0, 10))
  );
  npx([
    'prettier',
    '--write',
    `src/minigames/${names.SLUG}`,
    'src/stories/03-Minigames',
    'src/minigames/index.ts',
    'src/minigames/ui.index.ts',
    'src/engine/minigames/minigame.types.ts',
    'src/lib/minigameGolden.ts',
    'docs/minigames',
    'docs/starbot/DECISIONS.md',
  ]);
  process.stdout.write(
    `Created ${id}. Run \`npm run minigames:check\`, then replace the starter rules.\n`
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
