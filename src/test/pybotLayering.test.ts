import { describe, expect, it } from 'vitest';
import { violates } from './depcruiseProbe';

const CORE = 'src/pybot/vm/eval.ts';
const IDE = 'src/pybot-ide/Probe.tsx';
const NPM = 'npm';
const CORE_IMPORTS: readonly [string, boolean][] = [
  ['src/pybot/grammar/ast.ts', false],
  ['src/engine/constants.ts', false],
  ['src/engine/commands.ts', false],
  ['src/engine/gameState.types.ts', false],
  ['src/playkit/autopilot.ts', false],
  ['src/lib/records.ts', false],
  ['src/lib/noop.ts', false],
  ['src/engine/gameStateMachine.ts', true],
  ['src/game/gameReducer.ts', true],
  ['src/lib/persistence.ts', true],
  ['src/starbot/index.ts', true],
  ['src/hooks/useGame.ts', true],
  ['src/pybot-ide/Probe.tsx', true],
];

describe('pybot-core-pure (docs/pybot/SAFETY.md)', () => {
  it.each(CORE_IMPORTS)('core importing %s is forbidden: %s', (to, forbidden) => {
    expect(violates('pybot-core-pure', CORE, to)).toBe(forbidden);
  });

  it('exempts core tests', () => {
    expect(
      violates('pybot-core-pure', 'src/pybot/vm/eval.test.ts', 'src/game/gameReducer.ts')
    ).toBe(false);
  });
});

describe('pybot-core-no-packages (docs/pybot/SAFETY.md)', () => {
  it('forbids an npm package and a node builtin in the core', () => {
    expect(violates('pybot-core-no-packages', CORE, 'node_modules/react/index.js', NPM)).toBe(true);
    expect(violates('pybot-core-no-packages', CORE, 'node:fs', 'core')).toBe(true);
  });

  it('allows local files', () => {
    expect(violates('pybot-core-no-packages', CORE, 'src/pybot/grammar/ast.ts', 'local')).toBe(
      false
    );
  });
});

const IDE_IMPORTS: readonly [string, boolean][] = [
  ['src/pybot/check/check.ts', false],
  ['src/components/elements/ActionButton.tsx', false],
  ['src/components/ui/button.tsx', false],
  ['src/game/gameReducer.ts', false],
  ['src/lib/persistence.ts', false],
  ['src/lib/copilotSession.ts', false],
  ['src/lib/pybotVmLog.ts', false],
  ['src/engine/constants.ts', false],
  ['src/engine/gameState.types.ts', false],
  ['src/components/screens/ActionScreen.tsx', true],
  ['src/game/gameStateMachine.ts', true],
  ['src/lib/records.ts', true],
  ['src/hooks/useGame.ts', true],
  ['src/engine/mining.ts', true],
  ['src/playkit/autopilot.ts', true],
];

describe('pybot-ide-allowlist (docs/pybot/SAFETY.md)', () => {
  it.each(IDE_IMPORTS)('IDE importing %s is forbidden: %s', (to, forbidden) => {
    expect(violates('pybot-ide-allowlist', IDE, to)).toBe(forbidden);
  });
});

describe('pybot-ide-packages (docs/pybot/SAFETY.md)', () => {
  it('allows React, react-dom and CodeMirror', () => {
    expect(violates('pybot-ide-packages', IDE, 'node_modules/react/index.js', NPM)).toBe(false);
    expect(violates('pybot-ide-packages', IDE, 'node_modules/react-dom/client.js', NPM)).toBe(
      false
    );
    expect(
      violates('pybot-ide-packages', IDE, 'node_modules/@codemirror/view/dist/index.js', NPM)
    ).toBe(false);
    expect(
      violates('pybot-ide-packages', IDE, 'node_modules/@lezer/python/dist/index.js', NPM)
    ).toBe(false);
  });

  it('forbids any other package', () => {
    expect(violates('pybot-ide-packages', IDE, 'node_modules/lodash/index.js', NPM)).toBe(true);
    expect(violates('pybot-ide-packages', IDE, 'node_modules/rxjs/dist/index.js', NPM)).toBe(true);
  });
});

describe('pybot-not-imported-outside (docs/pybot/SAFETY.md, Phase 8 glue allowlist)', () => {
  it('forbids engine, playkit and non-glue app code from importing PyBot core', () => {
    expect(
      violates('pybot-not-imported-outside', 'src/engine/mining.ts', 'src/pybot/check/check.ts')
    ).toBe(true);
    expect(
      violates('pybot-not-imported-outside', 'src/playkit/x.ts', 'src/pybot/check/check.ts')
    ).toBe(true);
    expect(violates('pybot-not-imported-outside', 'src/App.tsx', 'src/pybot/check/check.ts')).toBe(
      true
    );
  });

  it('allows Phase 8 glue modules, PyBot itself, tests and stories to import PyBot core', () => {
    expect(
      violates('pybot-not-imported-outside', 'src/hooks/pybotDriver.ts', 'src/pybot/runner/step.ts')
    ).toBe(false);
    expect(
      violates('pybot-not-imported-outside', 'src/lib/pybotRuntime.ts', 'src/pybot/check/check.ts')
    ).toBe(false);
    expect(
      violates(
        'pybot-not-imported-outside',
        'src/components/layout/drawer/PyBotTab.tsx',
        'src/pybot/check/check.ts'
      )
    ).toBe(false);
    expect(violates('pybot-not-imported-outside', IDE, 'src/pybot/check/check.ts')).toBe(false);
    expect(
      violates(
        'pybot-not-imported-outside',
        'src/engine/mining.test.ts',
        'src/pybot/check/check.ts'
      )
    ).toBe(false);
    expect(
      violates(
        'pybot-not-imported-outside',
        'src/stories/pybot/Demo.stories.tsx',
        'src/pybot/check/check.ts'
      )
    ).toBe(false);
  });
});

describe('pybot-ide-not-imported-outside (keeps CodeMirror out of the mobile bundle)', () => {
  it('forbids engine, playkit, app code and Phase 8 glue from importing PyBotIDE', () => {
    expect(violates('pybot-ide-not-imported-outside', 'src/engine/mining.ts', IDE)).toBe(true);
    expect(violates('pybot-ide-not-imported-outside', 'src/playkit/x.ts', IDE)).toBe(true);
    expect(violates('pybot-ide-not-imported-outside', 'src/App.tsx', IDE)).toBe(true);
    expect(violates('pybot-ide-not-imported-outside', 'src/hooks/pybotDriver.ts', IDE)).toBe(true);
    expect(
      violates('pybot-ide-not-imported-outside', 'src/components/layout/drawer/PyBotTab.tsx', IDE)
    ).toBe(true);
  });

  it('allows PyBotIDE itself, tests and stories to import PyBotIDE', () => {
    expect(violates('pybot-ide-not-imported-outside', 'src/pybot-ide/App.tsx', IDE)).toBe(false);
    expect(violates('pybot-ide-not-imported-outside', 'src/engine/mining.test.ts', IDE)).toBe(
      false
    );
    expect(
      violates('pybot-ide-not-imported-outside', 'src/stories/pybot/Demo.stories.tsx', IDE)
    ).toBe(false);
  });
});
