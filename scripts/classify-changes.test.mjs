import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { classify, CATEGORY_NAMES } from './classify-changes.mjs';

const all = () => Object.fromEntries(CATEGORY_NAMES.map((name) => [name, false]));

const expectDocsOnly = (result) => {
  expect(result).toMatchObject({
    ...all(),
    documentation: true,
    any_code: false,
  });
};

describe('classify-changes', () => {
  describe('per-file independence (order must not matter)', () => {
    const files = ['src/engine/mining.test.ts', 'src/engine/mining.ts'];

    it.each([[files], [[...files].reverse()]])('flags source next to a unit test: %j', (list) => {
      expect(classify(list)).toMatchObject({ application_source: true, unit_tests: true });
    });

    it.each([
      ['docs/a.md', 'unknown.file'],
      ['unknown.file', 'docs/a.md'],
    ])('flags an unknown file next to docs: %j', (...list) => {
      expect(classify(list)).toMatchObject({ application_source: true, any_code: true });
    });

    it('flags source next to a story', () => {
      expect(
        classify(['src/stories/a.stories.tsx', 'src/engine/mining.ts']).application_source
      ).toBe(true);
    });
  });

  describe('application source', () => {
    it('classifies engine source as application source only', () => {
      expect(classify(['src/engine/mining.ts'])).toMatchObject({
        ...all(),
        application_source: true,
        engine_core: true,
        any_code: true,
      });
    });

    it('classifies screen and component source as application source', () => {
      expect(
        classify(['src/components/screens/SpaceportWelcome.tsx', 'src/app/GameShell.ts'])
      ).toMatchObject({
        ...all(),
        application_source: true,
        storybook_audit: true,
        any_code: true,
      });
    });

    it('classifies src/main.tsx and src/vite-env.d.ts as application source', () => {
      expect(classify(['src/main.tsx', 'src/vite-env.d.ts'])).toMatchObject({
        ...all(),
        application_source: true,
        any_code: true,
      });
    });

    it('does not classify test files under src/ as application source', () => {
      expect(classify(['src/engine/mining.test.ts']).application_source).toBe(false);
    });

    it('does not classify story files as application source', () => {
      expect(
        classify(['src/stories/screens/SpaceportWelcome.stories.tsx']).application_source
      ).toBe(false);
    });
  });

  describe('unit tests', () => {
    it('classifies src unit tests as unit tests and never as documentation', () => {
      const result = classify(['src/engine/mining.test.ts']);
      expect(result.unit_tests).toBe(true);
      expect(result.documentation).toBe(false);
      expect(result.any_code).toBe(true);
    });

    it('classifies jsdom component tests as unit tests', () => {
      expect(classify(['src/components/screens/SpaceportWelcome.test.tsx']).unit_tests).toBe(true);
    });

    it('classifies script tests (vitest node project) as unit tests', () => {
      expect(classify(['scripts/diff-coverage.test.mjs']).unit_tests).toBe(true);
    });

    it('classifies vitest setup/helpers under src/test as unit tests', () => {
      expect(classify(['src/test/setupDom.ts']).unit_tests).toBe(true);
    });
  });

  describe('e2e tests', () => {
    it('classifies Playwright specs as e2e tests', () => {
      expect(classify(['tests/e2e/spaceport-hub.spec.ts']).e2e_tests).toBe(true);
    });

    it('classifies Playwright helpers as e2e tests', () => {
      expect(classify(['tests/e2e/helpers/seedIndexedDb.ts']).e2e_tests).toBe(true);
    });

    it('classifies the Playwright app config as e2e tests (trips every check via any_code)', () => {
      const result = classify(['playwright.config.ts']);
      expect(result.e2e_tests).toBe(true);
      expect(result.documentation).toBe(false);
      expect(result.any_code).toBe(true);
    });

    it('classifies the Playwright Storybook config as e2e tests', () => {
      expect(classify(['playwright.storybook.config.ts']).e2e_tests).toBe(true);
    });
  });

  describe('storybook', () => {
    it('classifies stories under src/stories as storybook', () => {
      expect(classify(['src/stories/screens/SpaceportWelcome.stories.tsx']).storybook).toBe(true);
    });

    it('classifies colocated *.stories.tsx files as storybook', () => {
      expect(classify(['src/components/elements/ActionButton.stories.tsx']).storybook).toBe(true);
    });

    it('classifies .storybook configuration as storybook', () => {
      expect(classify(['.storybook/main.ts']).storybook).toBe(true);
    });
  });

  describe('storybook audit', () => {
    const auditFiles = [
      'src/components/elements/ActionButton.tsx',
      'src/stories/00-Elemental-UI/ActionButton.stories.tsx',
      'src/index.css',
      '.storybook/main.ts',
      '.storybook/preview.tsx',
      'src/components/elements/ActionButton.stories.tsx',
      'src/minigames/cargo-snag/ui/CargoSnagGame.tsx',
      'src/minigames/cargo-snag/CargoSnag.stories.tsx',
      'tests/e2e/accessibility.spec.ts',
      'tests/e2e/elemental-ui.spec.ts',
      'tests/e2e/minigame-sandbox.spec.ts',
      'playwright.storybook.config.ts',
      '.github/workflows/storybook-audit.yml',
    ];

    const nonAuditFiles = [
      'src/engine/mining.ts',
      'src/minigames/cargo-snag/sim.ts',
      'src/components/elements/ActionButton.test.tsx',
      'tests/e2e/spaceport-hub.spec.ts',
      'playwright.config.ts',
      '.github/workflows/ci.yml',
      'README.md',
    ];

    it.each(auditFiles)('flags %s', (file) => {
      expect(classify([file]).storybook_audit).toBe(true);
    });

    it.each(nonAuditFiles)('does not flag %s', (file) => {
      expect(classify([file]).storybook_audit).toBe(false);
    });

    it('stays in any_code so an audit-only change never classifies as docs-only', () => {
      const result = classify(['.storybook/main.ts']);
      expect(result.any_code).toBe(true);
      expect(result.documentation).toBe(false);
    });
  });

  describe('tooling configuration', () => {
    it('classifies eslint, TypeScript, Vite, knip and dependency-cruiser config as tooling config', () => {
      const result = classify([
        'eslint.config.js',
        'tsconfig.json',
        'tsconfig.node.json',
        'vite.config.ts',
        'knip.json',
        'knip.production.json',
        '.dependency-cruiser.cjs',
      ]);
      expect(result.tooling_config).toBe(true);
      expect(result.documentation).toBe(false);
      expect(result.any_code).toBe(true);
    });

    it('classifies Prettier, PostCSS, PWA, Stryker and husky config as tooling config', () => {
      expect(classify(['prettier.config.js']).tooling_config).toBe(true);
      expect(classify(['postcss.config.js']).tooling_config).toBe(true);
      expect(classify(['pwa-assets.config.ts']).tooling_config).toBe(true);
      expect(classify(['stryker.config.mjs']).tooling_config).toBe(true);
      expect(classify(['.husky/pre-commit']).tooling_config).toBe(true);
    });

    it('classifies scripts and CI/workflow files as tooling config, never documentation', () => {
      const workflow = classify(['.github/workflows/ci.yml']);
      expect(workflow.tooling_config).toBe(true);
      expect(workflow.documentation).toBe(false);

      const action = classify(['.github/actions/setup-node-deps/action.yml']);
      expect(action.tooling_config).toBe(true);

      const guard = classify(['scripts/guards/run.mjs']);
      expect(guard.tooling_config).toBe(true);

      const script = classify(['scripts/diff-coverage.mjs']);
      expect(script.tooling_config).toBe(true);
    });

    it('classifies every ESLint config spelling and custom rule as tooling config', () => {
      for (const file of [
        'eslint.config.js',
        'eslint.config.ts',
        'eslint.config.mjs',
        '.eslintrc.json',
        'eslint-rules/no-raw-html-controls-in-screens.cjs',
      ]) {
        const result = classify([file]);
        expect(result.tooling_config).toBe(true);
        expect(result.any_code).toBe(true);
        expect(result.documentation).toBe(false);
      }
    });

    it('classifies package.json and its lockfile as tooling config', () => {
      expect(classify(['package.json']).tooling_config).toBe(true);
      expect(classify(['package-lock.json']).tooling_config).toBe(true);
    });
  });

  describe('PyBot IDE territory', () => {
    it('flags the PyBot core, IDE and Playwright config as pybot_ide and keeps them source', () => {
      for (const file of [
        'src/pybot/vm/meter.ts',
        'src/pybot-ide/Probe.tsx',
        'pybot-ide/main.tsx',
        'playwright.pybot-ide.config.ts',
      ]) {
        const result = classify([file]);
        expect(result.pybot_ide, file).toBe(true);
        expect(result.any_code, file).toBe(true);
      }
      expect(classify(['src/pybot/vm/meter.ts']).application_source).toBe(true);
      expect(classify(['pybot-ide/main.tsx']).application_source).toBe(true);
    });

    it('does not flag engine, docs or unrelated files as pybot_ide', () => {
      expect(classify(['src/engine/mining.ts']).pybot_ide).toBe(false);
      expect(classify(['src/pybot-tools/x.ts']).pybot_ide).toBe(false);
      expect(classify(['docs/pybot/PLAN.md'])).toMatchObject({
        pybot_ide: false,
        documentation: true,
        any_code: false,
      });
    });

    it('flags a PyBot unit test as pybot_ide and as unit tests, not application source', () => {
      const result = classify(['src/pybot/check/check.test.ts']);
      expect(result).toMatchObject({
        pybot_ide: true,
        unit_tests: true,
        application_source: false,
      });
    });
  });

  describe('documentation', () => {
    it('classifies root Markdown as documentation-only', () => {
      expectDocsOnly(classify(['README.md']));
    });

    it('classifies docs/ Markdown as documentation-only', () => {
      expectDocsOnly(classify(['docs/starbot/PLAN.md']));
      expectDocsOnly(classify(['docs/mutation-testing.md']));
    });

    it('classifies screenshots as documentation-only', () => {
      expectDocsOnly(classify(['screenshots/t3/some-change/install-gate.png']));
    });

    it('classifies any *.md anywhere as documentation', () => {
      expectDocsOnly(classify(['docs/some-note.md']));
    });

    it('classifies agent-skill trees as documentation-only', () => {
      expectDocsOnly(classify(['.claude/skills/pr-audit-handoff/SKILL.md']));
      expectDocsOnly(classify(['.agents/skills/new-minigame/SKILL.md']));
    });

    it('classifies non-Markdown agent-skill assets as documentation-only', () => {
      expectDocsOnly(classify(['.agents/skills/some-skill/reference-data.json']));
    });

    it('does not treat scripts/ Markdown as documentation-only (scripts are tooling config)', () => {
      const result = classify(['scripts/some-note.md']);
      expect(result.documentation).toBe(true);
      expect(result.tooling_config).toBe(true);
      expect(result.any_code).toBe(true);
    });

    it('classifies a mix of only documentation files as documentation-only', () => {
      expectDocsOnly(
        classify(['README.md', 'docs/starbot/README.md', 'screenshots/t3/x/desktop-layout.png'])
      );
    });
  });

  describe('mixed PRs', () => {
    it('runs checks when docs are combined with application source', () => {
      const result = classify(['README.md', 'src/engine/mining.ts']);
      expect(result.documentation).toBe(true);
      expect(result.application_source).toBe(true);
      expect(result.any_code).toBe(true);
    });

    it('runs checks when docs are combined with unit tests', () => {
      const result = classify(['docs/starbot/PLAN.md', 'src/engine/mining.test.ts']);
      expect(result.documentation).toBe(true);
      expect(result.unit_tests).toBe(true);
      expect(result.any_code).toBe(true);
    });

    it('runs checks when docs are combined with E2E specs', () => {
      const result = classify(['README.md', 'tests/e2e/layout-audit.spec.ts']);
      expect(result.documentation).toBe(true);
      expect(result.e2e_tests).toBe(true);
      expect(result.any_code).toBe(true);
    });

    it('runs checks when docs are combined with tooling config', () => {
      const result = classify(['CLAUDE.md', '.github/workflows/ci.yml']);
      expect(result.documentation).toBe(true);
      expect(result.tooling_config).toBe(true);
      expect(result.any_code).toBe(true);
    });

    it('classifies unknown files conservatively as application source', () => {
      expect(classify(['backups/dump-2026.zip']).application_source).toBe(true);
      expect(classify(['backups/dump-2026.zip']).any_code).toBe(true);
    });

    it('classifies an empty change list as nothing', () => {
      expect(classify([])).toMatchObject({ ...all(), any_code: false });
    });
  });
});

describe('classify-changes CLI', () => {
  const runCli = (files) =>
    execFileSync(process.execPath, [path.resolve('scripts/classify-changes.mjs')], {
      input: files.join('\n') + '\n',
      encoding: 'utf8',
    });

  it('prints one name=value line per category for $GITHUB_OUTPUT', () => {
    const stdout = runCli(['src/engine/mining.ts']);
    const lines = stdout.trim().split('\n');
    expect(lines).toHaveLength(CATEGORY_NAMES.length);
    for (const line of lines) {
      expect(line).toMatch(
        /^(application_source|engine_core|unit_tests|e2e_tests|storybook|storybook_audit|tooling_config|pybot_ide|documentation|any_code)=(true|false)$/
      );
    }
    const parsed = Object.fromEntries(lines.map((line) => line.split('=')));
    expect(parsed.application_source).toBe('true');
    expect(parsed.any_code).toBe('true');
  });

  it('reports docs-only input with every flag false', () => {
    const stdout = runCli(['README.md']);
    const parsed = Object.fromEntries(
      stdout
        .trim()
        .split('\n')
        .map((line) => line.split('='))
    );
    expect(parsed.documentation).toBe('true');
    expect(parsed.any_code).toBe('false');
  });

  describe('engine core', () => {
    it('flags non-test engine source', () => {
      expect(classify(['src/engine/mining.ts']).engine_core).toBe(true);
      expect(classify(['src/engine/minigames/minigame.types.ts']).engine_core).toBe(true);
    });

    it('does not flag engine tests or stories', () => {
      expect(classify(['src/engine/mining.test.ts']).engine_core).toBe(false);
      expect(
        classify(['src/engine/gameStateMachine.properties.seeds.slow.test.ts']).engine_core
      ).toBe(false);
      expect(classify(['src/engine/mining.stories.tsx']).engine_core).toBe(false);
    });

    it('does not flag engine-adjacent files outside src/engine', () => {
      expect(classify(['src/minigames/signal-jammer/sim.ts']).engine_core).toBe(false);
      expect(classify(['src/engineering/notes.ts']).engine_core).toBe(false);
    });

    it('stays a subset of application source', () => {
      const result = classify(['src/engine/mining.ts']);
      expect(result.application_source).toBe(true);
      expect(result.any_code).toBe(true);
    });
  });
});
