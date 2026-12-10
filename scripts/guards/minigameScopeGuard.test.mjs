import { describe, expect, it } from 'vitest';
import {
  namesOfSlug,
  parseDiff,
  parseNameStatus,
  scopeProblems,
  sliceOf,
  targetOf,
} from './minigameScopeGuard.mjs';

const NEWLINE = String.fromCharCode(10);
const TAB = String.fromCharCode(9);
const SLUG = 'solar-flare-dodge';

const added = (file) => ({ status: 'A', file });
const modified = (file) => ({ status: 'M', file });

const NO_DIFF = { removed: [], added: [] };
const GENERATED_DIFFS = {
  'src/engine/minigames/minigame.types.ts': {
    removed: ["export type MinigameKind = 'SIGNAL_JAMMER' | 'MINING_PROBE_LANDER';"],
    added: [
      "export type MinigameKind = 'SIGNAL_JAMMER' | 'MINING_PROBE_LANDER' | 'SOLAR_FLARE_DODGE';",
    ],
  },
  'src/minigames/index.ts': {
    removed: [],
    added: [
      "import { SOLAR_FLARE_DODGE_BINDING } from '@/minigames/solar-flare-dodge/def';",
      '  SOLAR_FLARE_DODGE: SOLAR_FLARE_DODGE_BINDING,',
    ],
  },
  'src/minigames/ui.index.ts': {
    removed: [],
    added: [
      '  SOLAR_FLARE_DODGE: lazyMinigameUi(() =>',
      "    import('@/minigames/solar-flare-dodge/ui/solarFlareDodgeUi').then((module) => module.SOLAR_FLARE_DODGE_UI)",
      '  ),',
    ],
  },
};

const GENERATED_CHANGES = [
  added(`src/minigames/${SLUG}/def.ts`),
  added(`src/minigames/${SLUG}/sim.ts`),
  added(`src/minigames/${SLUG}/ui/SolarFlareDodgeHostView.tsx`),
  added(`src/minigames/${SLUG}/golden.ts`),
  added(`docs/starbot/decisions/minigames/${SLUG}.md`),
  added('src/stories/03-Minigames/SolarFlareDodge.stories.tsx'),
  ...Object.keys(GENERATED_DIFFS).map(modified),
];

function problemsOf({ branch = `game/${SLUG}`, changes, diffs = {}, defSource } = {}) {
  return scopeProblems({
    branch,
    changes,
    diffOf: (file) => diffs[file] ?? GENERATED_DIFFS[file] ?? NO_DIFF,
    headFileOf: () => defSource ?? 'export const X = bindMinigame({ kind: "X", triggers: [] });',
  });
}

describe('namesOfSlug', () => {
  it('derives every spelling the registration lines use', () => {
    expect(namesOfSlug(SLUG)).toEqual({
      slug: SLUG,
      id: 'SOLAR_FLARE_DODGE',
      pascal: 'SolarFlareDodge',
      camel: 'solarFlareDodge',
    });
  });
});

describe('sliceOf', () => {
  it('names the game folder of a game file', () => {
    expect(sliceOf('src/minigames/signal-jammer/sim.ts')).toBe('signal-jammer');
  });

  it.each([
    'src/minigames/index.ts',
    'src/minigames/kit/rng32.ts',
    'src/minigames/host/MinigameHost.tsx',
    'src/engine/gameStateMachine.ts',
  ])('treats %s as the shell', (file) => {
    expect(sliceOf(file)).toBeNull();
  });
});

describe('parseNameStatus and parseDiff', () => {
  it('reads the status letter and the path of each row', () => {
    expect(parseNameStatus(['A\tsrc/a.ts', 'M\tsrc/b.ts', ''].join(NEWLINE))).toEqual([
      { status: 'A', file: 'src/a.ts' },
      { status: 'M', file: 'src/b.ts' },
    ]);
    expect(parseNameStatus(`R100${TAB}src/old.ts${TAB}src/new.ts`)).toEqual([
      { status: 'R', file: 'src/new.ts' },
    ]);
  });

  it('keeps removed and added lines and drops the file headers', () => {
    const text = ['diff --git a/x b/x', '--- a/x', '+++ b/x', '@@ -1 +1 @@', '-old', '+new'].join(
      NEWLINE
    );
    expect(parseDiff(text)).toEqual({ removed: ['old'], added: ['new'] });
  });
});

describe('targetOf', () => {
  it('does not apply to a PR that touches no game and is not a game branch', () => {
    expect(targetOf('ux/wi-20', [])).toBeNull();
  });

  it.each(['shell/rework-host', 'w4/reads', 'w12/final'])('exempts the %s branch', (branch) => {
    expect(targetOf(branch, ['signal-jammer', 'mining-probe-lander'])).toBeNull();
  });

  it('takes the game from a game branch name', () => {
    expect(targetOf(`game/${SLUG}`, [])).toEqual({ slug: SLUG });
  });

  it('takes the game from the slice a differently named branch edits', () => {
    expect(targetOf('t3/tweak', ['signal-jammer'])).toEqual({ slug: 'signal-jammer' });
  });

  it('refuses a PR that edits two games', () => {
    expect(targetOf('t3/tweak', ['a-b', 'c-d'])).toEqual({
      error: 'one game per PR, but this PR changes a-b, c-d',
    });
  });
});

describe('scopeProblems', () => {
  it('passes what the generator writes', () => {
    expect(problemsOf({ changes: GENERATED_CHANGES })).toEqual([]);
  });

  it('passes the same PR whatever the branch is called', () => {
    expect(problemsOf({ branch: 'cheap/anything', changes: GENERATED_CHANGES })).toEqual([]);
  });

  it('passes a snapshot refresh', () => {
    const changes = [...GENERATED_CHANGES, modified('docs/CODEBASE_SNAPSHOT.md')];
    expect(problemsOf({ changes })).toEqual([]);
  });

  it('ignores a PR that touches no game', () => {
    expect(problemsOf({ branch: 'ux/wi-20', changes: [modified('src/engine/a.ts')] })).toEqual([]);
  });

  it.each([
    'docs/starbot/DECISIONS.md',
    'docs/starbot/decisions/minigames/signal-jammer.md',
    'src/lib/minigameGolden.ts',
    'src/engine/gameStateMachine.ts',
    'src/components/elements/ActionButton.tsx',
    'src/minigames/kit/rng32.ts',
    'src/minigames/host/MinigameHost.tsx',
    'src/minigames/signal-jammer/sim.ts',
    'src/test/minigameContract.ts',
    'scripts/guards/ownershipGate.mjs',
    'eslint.config.js',
    '.dependency-cruiser.cjs',
    'package.json',
    '.github/workflows/ci.yml',
    'scripts/guards/ratchet-baseline.json',
    'src/stories/03-Minigames/SignalJammer.stories.tsx',
  ])('names %s as out of scope', (file) => {
    const problems = problemsOf({ changes: [...GENERATED_CHANGES, modified(file)] });
    expect(problems[0]).toBe(`${file} is outside the scope of ${SLUG}`);
    expect(problems.at(-1)).toContain('Stop and report');
  });

  it('judges a game branch even when it changes no game file', () => {
    const problems = problemsOf({ changes: [modified('src/engine/a.ts')] });
    expect(problems[0]).toContain('src/engine/a.ts is outside the scope');
  });

  it('refuses a PR that edits two games', () => {
    const changes = [added(`src/minigames/${SLUG}/def.ts`), modified('src/minigames/a-b/sim.ts')];
    expect(problemsOf({ branch: 't3/x', changes })).toEqual([
      `one game per PR, but this PR changes ${SLUG}, a-b`,
    ]);
  });
});

describe('registration lines', () => {
  const only = (file, diff) =>
    problemsOf({ changes: [modified(file)], diffs: { [file]: diff } }).slice(0, -1);

  it('accepts a kind union that a long list reflowed onto lines', () => {
    const file = 'src/engine/minigames/minigame.types.ts';
    const diff = {
      removed: ["export type MinigameKind = 'A_B' | 'C_D';"],
      added: ['export type MinigameKind =', "  | 'A_B'", "  | 'C_D'", "  | 'SOLAR_FLARE_DODGE';"],
    };
    expect(only(file, diff)).toEqual([]);
  });

  it.each([
    [
      'drops a kind',
      ["export type MinigameKind = 'A_B' | 'C_D';"],
      ["export type MinigameKind = 'A_B' | 'SOLAR_FLARE_DODGE';"],
    ],
    [
      'adds another game',
      ["export type MinigameKind = 'A_B';"],
      ["export type MinigameKind = 'A_B' | 'SOLAR_FLARE_DODGE' | 'EVIL_GAME';"],
    ],
    [
      'adds other code',
      ["export type MinigameKind = 'A_B';"],
      ["export type MinigameKind = 'A_B' | 'SOLAR_FLARE_DODGE';", 'export const x = 1;'],
    ],
    [
      'does not add the game',
      ["export type MinigameKind = 'A_B';"],
      ["export type MinigameKind = 'A_B' | 'OTHER_GAME';"],
    ],
  ])('refuses a kind union that %s', (_name, removed, addedLines) => {
    const file = 'src/engine/minigames/minigame.types.ts';
    expect(only(file, { removed, added: addedLines })).toEqual([
      "src/engine/minigames/minigame.types.ts may only gain 'SOLAR_FLARE_DODGE'",
    ]);
  });

  it.each(['src/minigames/index.ts', 'src/minigames/ui.index.ts'])(
    'refuses %s lines that remove or add something else',
    (file) => {
      const message = `${file} may only gain lines that register SOLAR_FLARE_DODGE`;
      expect(only(file, { removed: ['  OTHER: OTHER_BINDING,'], added: [] })).toEqual([message]);
      expect(only(file, { removed: [], added: ['  const hijack = 1;'] })).toEqual([message]);
    }
  );

  it.each([
    ['a removed row', ['| MG-SOLAR-FLARE-DODGE-001 | 2026-12-10 | Old. | Why. |'], []],
    ['prose', [], ['Some prose.']],
  ])('refuses a ledger change that adds %s', (_name, removed, addedLines) => {
    const file = 'docs/starbot/decisions/minigames/solar-flare-dodge.md';
    expect(only(file, { removed, added: addedLines })).toEqual([
      `${file} may only gain decision rows`,
    ]);
  });

  it('accepts a ledger that only gains rows, and a ledger a new game creates', () => {
    const file = 'docs/starbot/decisions/minigames/solar-flare-dodge.md';
    const row = '| MG-SOLAR-FLARE-DODGE-002 | 2026-12-10 | Re-record. | Verdicts moved. |';
    expect(only(file, { removed: [], added: [row] })).toEqual([]);
    expect(problemsOf({ changes: [...GENERATED_CHANGES] })).toEqual([]);
  });

  it('refuses a ledger for another game', () => {
    const file = 'docs/starbot/decisions/minigames/signal-jammer.md';
    expect(problemsOf({ changes: [...GENERATED_CHANGES, modified(file)] })[0]).toBe(
      `${file} is outside the scope of ${SLUG}`
    );
  });
});

describe('triggers', () => {
  const defPath = `src/minigames/${SLUG}/def.ts`;
  const message = `${defPath}: a game PR must leave triggers empty; wiring a trigger is an owner change`;

  it('refuses a new game that claims a trigger', () => {
    const defSource = "bindMinigame({ kind: 'X', triggers: ['LANE_AMBUSH'] })";
    expect(problemsOf({ changes: [added(defPath)], defSource })[0]).toBe(message);
  });

  it('accepts a new game that leaves triggers empty, however it is spaced', () => {
    expect(problemsOf({ changes: [added(defPath)], defSource: 'triggers: [ ],' })).toEqual([]);
  });

  it('refuses an edit to the triggers of an existing def', () => {
    const diffs = {
      [defPath]: { removed: ['  triggers: [],'], added: ["  triggers: ['BODY_LANDING'],"] },
    };
    expect(problemsOf({ changes: [modified(defPath)], diffs })[0]).toBe(message);
  });

  it('accepts any other edit to an existing def', () => {
    const diffs = { [defPath]: { removed: ['  simRevision: 1,'], added: ['  simRevision: 2,'] } };
    expect(problemsOf({ changes: [modified(defPath)], diffs })).toEqual([]);
  });
});
