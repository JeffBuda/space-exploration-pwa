import { createRequire } from 'node:module';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

interface PathCondition {
  readonly path?: string | readonly string[];
  readonly pathNot?: string | readonly string[];
}
interface DepcruiseRule {
  readonly name: string;
  readonly from: PathCondition;
  readonly to: PathCondition;
}
interface Module {
  readonly blocks: readonly Linter.Config[];
}

const load = createRequire(import.meta.url);
const { forbidden } = load('../../.dependency-cruiser.cjs') as {
  readonly forbidden: readonly DepcruiseRule[];
};
const uiBans = (load('../../eslint-rules/minigameUiBans.cjs') as Module).blocks;
const rawControls = load('../../eslint-rules/no-raw-html-controls-in-screens.cjs') as {
  create: unknown;
};

/** `group` stands in for dependency-cruiser's `$1`: the first capture group of the `from` path. */
function matches(condition: PathCondition, file: string, group = ''): boolean {
  const notList = [condition.pathNot ?? []].flat().map((pattern) => pattern.replace('$1', group));
  const paths = [condition.path ?? []].flat();
  const included = paths.length === 0 || paths.some((pattern) => new RegExp(pattern).test(file));
  return included && !notList.some((pattern) => new RegExp(pattern).test(file));
}

function violates(rule: string, from: string, to: string): boolean {
  const found = forbidden.find((candidate) => candidate.name === rule);
  if (!found) throw new Error(`no depcruise rule ${rule}`);
  const fromPath = [found.from.path ?? []].flat()[0];
  const group = fromPath === undefined ? '' : (new RegExp(fromPath).exec(from)?.[1] ?? '');
  return matches(found.from, from) && matches(found.to, to, group);
}

describe.each(['src/engine/minigames', 'src/minigames'])('depcruise rules in %s', (tree) => {
  it('closes a sim in a nested game folder', () => {
    expect(violates('minigame-sim-closed', `${tree}/probe/x.sim.ts`, 'src/lib/records.ts')).toBe(
      true
    );
    expect(
      violates('minigame-sim-closed', `${tree}/probe/x.sim.ts`, `${tree}/probe/x.types.ts`)
    ).toBe(false);
    expect(
      violates('minigame-sim-closed', `${tree}/probe/x.sim.ts`, 'src/engine/constants.ts')
    ).toBe(false);
  });

  it('closes the kit', () => {
    expect(violates('minigame-kit-closed', `${tree}/kit/rng.ts`, `${tree}/x.sim.ts`)).toBe(true);
    expect(violates('minigame-kit-closed', `${tree}/kit/rng.ts`, `${tree}/kit/fixed.ts`)).toBe(
      false
    );
  });

  it('lets only the game list import a def', () => {
    const binding = 'src/minigames/x/def.ts';
    expect(violates('bindings-only-from-registry', 'src/components/Foo.tsx', binding)).toBe(true);
    expect(violates('bindings-only-from-registry', 'src/hooks/useFoo.ts', binding)).toBe(true);
    expect(violates('bindings-only-from-registry', 'src/minigames/index.ts', binding)).toBe(false);
    expect(violates('bindings-only-from-registry', 'src/game/gameReducer.ts', binding)).toBe(false);
  });
});

describe('slice layout rules', () => {
  const SIM = 'src/minigames/probe/sim.ts';

  it('closes a sim named sim.ts as well as x.sim.ts', () => {
    expect(violates('minigame-sim-closed', SIM, 'src/lib/records.ts')).toBe(true);
    expect(violates('minigame-sim-closed', SIM, 'src/minigames/probe/types.ts')).toBe(false);
    expect(violates('minigame-sim-closed', SIM, 'src/minigames/probe/constants.ts')).toBe(false);
    expect(violates('minigame-sim-closed', SIM, 'src/minigames/kit/rng.ts')).toBe(false);
  });

  it('keeps the engine, playkit, starbot, lib and components game-blind', () => {
    const def = 'src/minigames/probe/def.ts';
    for (const from of [
      'src/engine/x.ts',
      'src/playkit/x.ts',
      'src/starbot/x.ts',
      'src/lib/x.ts',
      'src/components/x/Y.tsx',
    ]) {
      expect(violates('engine-closed-to-minigames', from, def)).toBe(true);
    }
    expect(violates('engine-closed-to-minigames', 'src/game/x.ts', def)).toBe(false);
    expect(violates('engine-closed-to-minigames', 'src/engine/x.test.ts', def)).toBe(false);
  });

  it('lets the host import only the two lists', () => {
    const host = 'src/minigames/host/Host.tsx';
    expect(violates('minigame-host-only-lists', host, 'src/minigames/probe/sim.ts')).toBe(true);
    expect(violates('minigame-host-only-lists', host, 'src/minigames/index.ts')).toBe(false);
    expect(violates('minigame-host-only-lists', host, 'src/minigames/ui.index.ts')).toBe(false);
    expect(violates('minigame-host-only-lists', host, 'src/components/elements/X.tsx')).toBe(false);
  });

  it('stops one game importing another, or the reducer', () => {
    const from = 'src/minigames/probe/ui/View.tsx';
    expect(violates('minigame-slice-no-cross-game', from, 'src/minigames/other/sim.ts')).toBe(true);
    expect(violates('minigame-slice-no-cross-game', from, 'src/minigames/probe/sim.ts')).toBe(
      false
    );
    expect(violates('minigame-slice-no-cross-game', from, 'src/minigames/kit/rng.ts')).toBe(false);
    expect(violates('minigame-slice-not-reducer', from, 'src/game/gameReducer.ts')).toBe(true);
    expect(violates('minigame-slice-not-reducer', from, 'src/engine/gameStateMachine.ts')).toBe(
      true
    );
    expect(
      violates('minigame-slice-not-reducer', from, 'src/engine/gameStateMachine.types.ts')
    ).toBe(false);
  });

  it('keeps a slice outside ui/ free of React and the shell', () => {
    const from = 'src/minigames/probe/def.ts';
    expect(violates('minigame-slice-no-react', from, 'src/hooks/useX.ts')).toBe(true);
    expect(violates('minigame-slice-no-react', from, 'src/components/elements/X.tsx')).toBe(true);
    expect(
      violates('minigame-slice-no-react', 'src/minigames/probe/ui/View.tsx', 'src/hooks/useX.ts')
    ).toBe(false);
    expect(violates('minigame-slice-no-react', from, 'src/engine/minigames/bind.ts')).toBe(false);
  });
});

describe('composition root rules', () => {
  it('keeps src/game below hooks, components and app', () => {
    expect(violates('game-not-upward', 'src/game/gameReducer.ts', 'src/hooks/useFoo.ts')).toBe(
      true
    );
    expect(violates('game-not-upward', 'src/game/gameReducer.ts', 'src/components/Foo.tsx')).toBe(
      true
    );
    expect(
      violates('game-not-upward', 'src/game/gameReducer.ts', 'src/engine/gameStateMachine.ts')
    ).toBe(false);
    expect(violates('game-not-upward', 'src/game/gameReducer.test.ts', 'src/hooks/useFoo.ts')).toBe(
      false
    );
  });

  it('lets only the composition root import the registry', () => {
    const registry = 'src/minigames/index.ts';
    expect(violates('registry-only-from-game', 'src/lib/universe.ts', registry)).toBe(true);
    expect(violates('registry-only-from-game', 'src/hooks/useFoo.ts', registry)).toBe(true);
    expect(violates('registry-only-from-game', 'src/game/gameReducer.ts', registry)).toBe(false);
    expect(violates('registry-only-from-game', 'src/test/oracles.ts', registry)).toBe(false);
    expect(violates('registry-only-from-game', 'src/lib/x.test.ts', registry)).toBe(false);
  });

  it('stops the engine from importing the composition root, except in tests', () => {
    expect(
      violates('engine-not-game', 'src/engine/gameStateMachine.ts', 'src/game/gameReducer.ts')
    ).toBe(true);
    expect(
      violates('engine-not-game', 'src/engine/gameStateMachine.test.ts', 'src/game/gameReducer.ts')
    ).toBe(false);
    expect(
      violates('engine-not-game', 'src/hooks/usePersistentGame.ts', 'src/game/gameReducer.ts')
    ).toBe(false);
  });
});

const linter = new Linter({ configType: 'flat' });

describe('UI timer bans', () => {
  const config: Linter.Config[] = [
    { files: ['**/*.{ts,tsx}'], languageOptions: { parser: tseslint.parser } },
    ...uiBans,
  ];
  const ruleIds = (code: string, filename: string) =>
    linter.verify(code, config, { filename }).map((message) => message.ruleId);

  it.each([
    'src/components/lander/LanderCanvas.tsx',
    'src/app/LanderContainer.tsx',
    'src/minigames/mining-probe-lander/ui/useLanderControls.ts',
    'src/hooks/useMinigameRunner.ts',
    'src/minigames/probe/ui/View.tsx',
  ])('flags rAF and timers in %s', (file) => {
    const ids = ruleIds('requestAnimationFrame(() => 1); setTimeout(() => 1, 5);', file);
    expect(ids).toEqual(['no-restricted-globals', 'no-restricted-globals']);
  });

  it('leaves tests, other hooks and the frame source alone', () => {
    const code = 'setTimeout(() => 1, 5);';
    expect(ruleIds(code, 'src/components/lander/Probe.test.tsx')).toEqual([]);
    expect(ruleIds(code, 'src/hooks/useCentralizedTick.ts')).toEqual([]);
    expect(ruleIds(code, 'src/lib/frameSource.ts')).toEqual([]);
    expect(ruleIds(code, 'src/components/layout/drawer/LogTab.tsx')).toEqual([]);
  });
});

describe('elemental UI rule scope', () => {
  const config: Linter.Config[] = [
    {
      files: ['**/*.tsx'],
      languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
      plugins: { probe: { rules: { raw: rawControls as never } } },
      rules: { 'probe/raw': 'error' },
    },
  ];
  const count = (filename: string) =>
    linter.verify('export const a = <button type="button">x</button>;', config, { filename })
      .length;

  it('flags a raw button in any component folder but the design system', () => {
    expect(count('src/components/lander/Probe.tsx')).toBe(1);
    expect(count('src/components/map/Probe.tsx')).toBe(1);
    expect(count('src/components/elements/Probe.tsx')).toBe(0);
    expect(count('src/components/ui/Probe.tsx')).toBe(0);
    expect(count('src/minigames/probe/ui/Probe.tsx')).toBe(1);
    expect(count('src/minigames/probe/sim.tsx')).toBe(0);
  });
});
