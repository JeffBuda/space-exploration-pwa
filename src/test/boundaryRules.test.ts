import { createRequire } from 'node:module';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

interface PathCondition {
  readonly path?: string;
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

function matches(condition: PathCondition, file: string): boolean {
  const notList = [condition.pathNot ?? []].flat();
  const included = condition.path === undefined || new RegExp(condition.path).test(file);
  return included && !notList.some((pattern) => new RegExp(pattern).test(file));
}

function violates(rule: string, from: string, to: string): boolean {
  const found = forbidden.find((candidate) => candidate.name === rule);
  if (!found) throw new Error(`no depcruise rule ${rule}`);
  return matches(found.from, from) && matches(found.to, to);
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

  it('keeps the engine game-blind, except in its tests', () => {
    const def = 'src/minigames/signal-jammer/def.ts';
    expect(violates('engine-not-minigames', 'src/engine/gameStateMachine.ts', def)).toBe(true);
    expect(violates('engine-not-minigames', 'src/engine/gameStateMachine.test.ts', def)).toBe(
      false
    );
    expect(violates('engine-not-minigames', 'src/game/gameReducer.ts', def)).toBe(false);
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
