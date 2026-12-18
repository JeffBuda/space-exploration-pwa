import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactRefresh from 'eslint-plugin-react-refresh';
import boundaries from 'eslint-plugin-boundaries';
import vitest from 'eslint-plugin-vitest';
import globals from 'globals';
import eslintConfigPrettier from 'eslint-config-prettier';
import noDuplicateComponentNames from './eslint-rules/no-duplicate-component-names.cjs';
import noSetStateInRender from './eslint-rules/no-setstate-in-render.cjs';
import noEslintDisableWithoutReason from './eslint-rules/no-eslint-disable-without-reason.cjs';
import noRawHtmlControlsInScreens from './eslint-rules/no-raw-html-controls-in-screens.cjs';
import announcerOwnership from './eslint-rules/announcer-ownership.cjs';
import minigameDeterminism from './eslint-rules/minigameDeterminism.cjs';
import minigameUiBans from './eslint-rules/minigameUiBans.cjs';
import portability from './eslint-rules/portableLayers.cjs';
import noSyntheticClicks from './eslint-rules/no-synthetic-clicks.cjs';
import pybotLint from './eslint-rules/pybot.cjs';

/** The shell around the engine: persistence, hooks, components and their stories. */
const SHELL_LAYERS = ['db', 'hooks', 'components', 'stories'];

/** Boundary policy: the `from` layer may not import any of the `types` layers. */
const mayNotImport = (from, types) => ({
  from: { element: { type: from } },
  disallow: { to: { element: { types } } },
});

/** Boundary policy: the test files of the `from` layer may import the `types` layers. */
const testsMayImport = (from, types) => ({
  from: { element: { type: from }, file: { categories: 'test' } },
  allow: { to: { element: { types } } },
});

export default tseslint.config(
  // Stale `eslint-disable` comments are errors, so suppressions never outlive their cause.
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  {
    ignores: [
      'dist',
      'coverage',
      'storybook-static',
      'node_modules',
      'playwright-report',
      'test-results',
      'dev-dist',
      '*.config.*',
      '.storybook',
      '.github/tests',
      '.stryker-tmp',
    ],
  },
  {
    extends: [
      js.configs.recommended,
      ...tseslint.configs.strictTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
    ],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true },
        project: './tsconfig.json',
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
      'react-refresh': reactRefresh,
      boundaries: boundaries,
      'no-duplicate-component-names': {
        rules: {
          'no-duplicate-component-names': noDuplicateComponentNames,
        },
      },
      'no-setstate-in-render': {
        rules: {
          'no-setstate-in-render': noSetStateInRender,
        },
      },
      'no-eslint-disable-without-reason': {
        rules: {
          'no-eslint-disable-without-reason': noEslintDisableWithoutReason,
        },
      },
      'no-raw-html-controls-in-screens': {
        rules: {
          'no-raw-html-controls-in-screens': noRawHtmlControlsInScreens,
        },
      },
    },
    settings: {
      react: { version: '19.3' },
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
        },
      },
      'boundaries/elements': [
        // Shell view-models and screen renderers composed by App.tsx (may use engine + components).
        { type: 'app', pattern: 'src/app/**' },
        { type: 'engine', pattern: 'src/engine/**' },
        // The composition root: the only place that names both the engine and its games.
        { type: 'game', pattern: 'src/game/**' },
        // A game's screens, hooks and painters, React code that may use hooks and components.
        // The generic host: runs any game through the two game lists, never a specific game.
        { type: 'minigame-host', pattern: 'src/minigames/host/**' },
        // The deterministic game-math kit: pure integer helpers shared by sims.
        { type: 'minigame-kit', pattern: 'src/minigames/kit/**' },
        {
          type: 'minigame-ui',
          pattern: 'src/minigames/**/ui/**',
        },
        // Game content: one slice per game (types, sim, def). Only the composition root and the UI reach it.
        { type: 'minigames', pattern: 'src/minigames/**' },
        { type: 'playkit', pattern: 'src/playkit/**' },
        { type: 'starbot', pattern: 'src/starbot/**' },
        { type: 'db', pattern: 'src/db/**' },
        { type: 'lib', pattern: 'src/lib/**' },
        { type: 'utils', pattern: 'src/utils/**' },
        { type: 'hooks', pattern: 'src/hooks/**' },
        { type: 'components', pattern: 'src/components/**' },
        { type: 'stories', pattern: 'src/stories/**' },
        // Shared Vitest helpers (jsdom setup, deepFreeze) — imported only by *.test files.
        { type: 'test-support', pattern: 'src/test/**' },
        { type: 'e2e', pattern: 'tests/e2e/**' },
        // PyBot territory (docs/pybot/SAFETY.md): pure core, the IDE built on it, and their tests.
        { type: 'pybot', pattern: 'src/pybot/**' },
        { type: 'pybot-ide', pattern: ['src/pybot-ide/**', 'pybot-ide/**'] },
        { type: 'pybot-tests', pattern: 'tests/pybot/**' },
      ],
      'boundaries/files': [
        { category: 'test', pattern: 'src/**/*.test.{ts,tsx}' },
        // The two files that list every game's def and UI.
        {
          category: 'minigame-list',
          pattern: ['src/minigames/index.ts', 'src/minigames/ui.index.ts'],
        },
        // Entry files that sit above every layer.
        { category: 'entry', pattern: ['src/App.tsx', 'src/main.tsx'] },
        // Engine files that sit below components in the documented layering
        // (types -> constants -> engine -> hooks -> components), plus pure render-math helpers.
        {
          category: 'engine-types',
          pattern: ['src/engine/**/*.types.ts', 'src/engine/mapTypes.ts'],
        },
        { category: 'engine-constants', pattern: 'src/engine/constants.ts' },
        {
          category: 'engine-render-math',
          pattern: [
            'src/engine/routeEngine.ts',
            'src/engine/systemOrbitLayout.ts',
            'src/engine/systemOrbitVisuals.ts',
            'src/engine/celestialAppearance.ts',
            'src/engine/phaseTraits.ts',
          ],
        },
        { category: 'engine-commands', pattern: 'src/engine/commands.ts' },
        // The only lib modules PyBot core may import (SAFETY.md); the IDE may read persistence.
        { category: 'lib-pure', pattern: ['src/lib/records.ts', 'src/lib/noop.ts'] },
        { category: 'lib-persistence', pattern: 'src/lib/persistence.ts' },
        { category: 'game-reducer', pattern: 'src/game/gameReducer.ts' },
        {
          category: 'shared-ui-primitives',
          pattern: ['src/components/elements/**', 'src/components/ui/**'],
        },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react-refresh/only-export-components': ['error', { allowConstantExport: true }],

      // ---- Custom rules ----
      'no-setstate-in-render/no-setstate-in-render': 'error',
      'no-eslint-disable-without-reason/no-eslint-disable-without-reason': 'error',
      'no-raw-html-controls-in-screens/no-raw-html-controls-in-screens': 'error',

      // ---- Strict TypeScript escape-hatch bans ----
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-expect-error': 'allow-with-description',
        },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      // Arrow shorthand like `onClick={() => dispatch(x)}` is idiomatic React; statement positions stay banned.
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      // Conflicts with `no-non-null-assertion` (this project bans `!`); it would rewrite `as T` into `!`.
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
      // `while (true)` with an inner break/return is idiomatic.
      '@typescript-eslint/no-unnecessary-condition': [
        'error',
        { allowConstantLoopConditions: true },
      ],
      // Numbers in templates are safe and ubiquitous in HUD/log text; any/nullish/boolean stay banned.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        // ignoreRestSiblings: `const { drop, ...keep } = obj` is the idiom for omitting a key.
        { argsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],

      // ---- SOLID / single-purpose & file-size budgets ----
      complexity: ['error', { max: 20 }],
      'max-lines': ['error', { max: 350, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 5],
      'no-duplicate-imports': 'error',
      'no-duplicate-component-names/no-duplicate-component-names': 'error',

      // ---- React & iOS PWA guardrails ----
      'react/jsx-key': 'error',
      'react/jsx-no-duplicate-props': 'error',
      'react/no-unstable-nested-components': 'error',
      'react/self-closing-comp': 'error',
      'react/jsx-no-leaked-render': 'error',
      'no-alert': 'error',
      'no-console': 'error',
      'no-warning-comments': ['error', { terms: ['todo', 'fixme', 'xxx'], location: 'anywhere' }],

      // ---- Banned stack drift ----
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'solid-js',
              message: 'This project uses React 18+, not SolidJS.',
            },
            {
              name: 'corvu',
              message: 'Use Vaul (Drawer) + shadcn/ui instead of Corvu.',
            },
          ],
          patterns: [
            {
              group: ['@kobalte/*'],
              message: 'Use shadcn/ui + Radix primitives instead of Kobalte.',
            },
          ],
        },
      ],

      // ---- Ban Math.random() & setInterval() ----
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message:
            'Math.random() is banned project-wide. Use createScopedRng() from src/engine/codexNaming.ts for deterministic randomness.',
        },
        {
          object: 'window',
          property: 'setInterval',
          message:
            'window.setInterval is banned due to iOS Safari background throttling. Game time flows only through TICK actions from useCentralizedTick.',
        },
      ],

      // ---- Restrict useEffect to hooks layer ----
      // Components should be pure; side-effects belong in hooks or the centralized tick loop in App.tsx
      // useCallback is allowed in components for event handler memoization (standard React pattern)
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.name='useEffect'][callee.type='Identifier'][arguments.length>0]",
          message:
            'useEffect is restricted to src/hooks/** and src/App.tsx. Use the centralized tick loop in App.tsx for time-based logic, or move side-effects to a custom hook.',
        },
      ],

      // ---- Architectural boundary enforcement ----
      'boundaries/no-unknown-files': 'error',
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          policies: [
            // Engine: pure layer — must not depend on db, hooks, components
            mayNotImport('engine', [
              'db',
              'hooks',
              'components',
              'stories',
              'playkit',
              'starbot',
              'game',
              'minigames',
              'minigame-ui',
              'minigame-host',
              'minigame-kit',
            ]),
            // The composition root builds the reducer: engine and games below it, nothing above.
            mayNotImport('game', [...SHELL_LAYERS, 'playkit', 'starbot', 'app']),
            // Playkit: framework-free read models and helpers — engine and lib only
            mayNotImport('playkit', [
              'db',
              'hooks',
              'components',
              'stories',
              'starbot',
              'app',
              'game',
              'minigames',
              'minigame-ui',
              'minigame-host',
              'minigame-kit',
            ]),
            // Starbot: conversation layer — playkit and lib, plus engine types and constants only,
            // so it can never reach the reducer or createInitialGameState (its write path is dispatch).
            mayNotImport('starbot', [
              'engine',
              'db',
              'hooks',
              'components',
              'stories',
              'app',
              'game',
              'minigames',
              'minigame-ui',
              'minigame-host',
              'minigame-kit',
            ]),
            {
              from: { element: { type: 'starbot' } },
              allow: {
                to: { file: { categories: ['engine-types', 'engine-constants'] } },
              },
            },
            // ...and test files, which may build engine fixtures.
            testsMayImport('starbot', ['engine']),
            // The headless endgame bot (an engine test) plays the game through playkit/autopilot.
            testsMayImport('engine', [
              'playkit',
              'game',
              'minigames',
              'minigame-ui',
              'minigame-host',
              'minigame-kit',
            ]),
            // A game slice is pure content over the engine port: no state, no UI, no persistence.
            mayNotImport('minigames', [
              'db',
              'hooks',
              'components',
              'stories',
              'playkit',
              'starbot',
              'app',
              'game',
              'minigame-ui',
              'minigame-host',
            ]),
            // The kit is below every game: it imports nothing but the engine port and itself.
            mayNotImport('minigame-kit', [
              'db',
              'hooks',
              'components',
              'stories',
              'playkit',
              'starbot',
              'app',
              'game',
              'lib',
              'minigames',
              'minigame-ui',
              'minigame-host',
            ]),
            // The host is generic: engine types and constants, components and hooks, and the two lists only.
            mayNotImport('minigame-host', [
              'engine',
              'db',
              'game',
              'playkit',
              'starbot',
              'stories',
              'minigames',
              'minigame-ui',
            ]),
            {
              from: { element: { type: 'minigame-host' } },
              allow: {
                to: {
                  file: {
                    categories: [
                      'engine-types',
                      'engine-constants',
                      'engine-render-math',
                      'minigame-list',
                    ],
                  },
                },
              },
            },
            // A game's UI reads engine types, constants and render math like a component, and never reaches state, persistence or the reducer.
            mayNotImport('minigame-ui', ['engine', 'db', 'game', 'playkit', 'starbot', 'stories']),
            {
              from: { element: { type: 'minigame-ui' } },
              allow: {
                to: {
                  file: { categories: ['engine-types', 'engine-constants', 'engine-render-math'] },
                },
              },
            },
            testsMayImport('minigame-ui', ['engine', 'db', 'game']),
            {
              from: { element: { type: 'minigames' }, file: { categories: 'minigame-list' } },
              allow: { to: { element: { types: ['minigame-ui', 'minigame-host', 'minigames'] } } },
            },
            // ...and its tests, which run whole games through the composition root.
            testsMayImport('minigames', ['game']),
            // Playkit tests drive the same composed reducer the app runs.
            testsMayImport('playkit', ['game']),
            // Db: persistence layer — must not depend on any other internal layer
            {
              from: { element: { type: 'db' } },
              disallow: {
                to: {
                  element: {
                    types: ['engine', 'hooks', 'components', 'utils', 'stories'],
                  },
                },
              },
            },
            // Components: presentation layer — must not import engine or db directly
            // Test files (category: 'test') are exempt from boundary checks
            {
              from: { element: { type: 'components' } },
              disallow: {
                to: { element: { types: ['engine', 'db', 'game'] } },
              },
            },
            // ...except engine types, constants and the pure render-math helpers (the allowlist; any
            // other engine module, i.e. game logic, stays off limits to components).
            {
              from: { element: { type: 'components' } },
              allow: {
                to: {
                  file: {
                    categories: ['engine-types', 'engine-constants', 'engine-render-math'],
                  },
                },
              },
            },
            // ...and test files, which may reach into the engine for fixtures (the LAST matching
            // policy decides, so this allow must come after the disallow above).
            testsMayImport('components', ['engine', 'db', 'game']),
            // Hooks: must not depend on components
            {
              from: { element: { type: 'hooks' } },
              disallow: {
                to: {
                  element: { types: ['components'] },
                },
              },
            },
            // Utils: pure utilities — must not depend on any other internal layer
            {
              from: { element: { type: 'utils' } },
              disallow: {
                to: {
                  element: {
                    types: ['engine', 'db', 'hooks', 'components', 'stories'],
                  },
                },
              },
            },
            // No file (source or test) should import from test files
            {
              disallow: {
                to: { file: { categories: 'test' } },
              },
            },
            // E2E tests: interact with the app via browser UI only
            {
              from: { element: { type: 'e2e' } },
              disallow: {
                to: {
                  element: {
                    types: ['engine', 'db', 'hooks', 'utils', 'components'],
                  },
                },
              },
            },
            // PyBot is territory: nothing outside it imports src/pybot or src/pybot-ide (the Phase 8
            // glue allowlist starts empty). Stories and tests may; they are demos and checks.
            { disallow: { to: { element: { types: ['pybot', 'pybot-ide'] } } } },
            {
              from: { element: { type: 'stories' } },
              allow: { to: { element: { types: ['pybot', 'pybot-ide'] } } },
            },
            {
              from: { element: { types: ['pybot', 'pybot-ide', 'pybot-tests'] } },
              allow: { to: { element: { types: ['pybot', 'pybot-ide'] } } },
            },
            // The pure core: engine types and constants, the command registry, playkit and two lib helpers.
            mayNotImport('pybot', [
              'db',
              'hooks',
              'components',
              'stories',
              'app',
              'game',
              'minigames',
              'minigame-ui',
              'minigame-host',
              'minigame-kit',
              'starbot',
              'engine',
              'lib',
              'pybot-ide',
            ]),
            {
              from: { element: { type: 'pybot' } },
              allow: {
                to: {
                  file: {
                    categories: ['engine-types', 'engine-constants', 'engine-commands', 'lib-pure'],
                  },
                },
              },
            },
            // The IDE: the core, its own files, the shared UI primitives, the reducer, and persistence to read.
            mayNotImport('pybot-ide', [
              'db',
              'hooks',
              'app',
              'game',
              'minigames',
              'minigame-ui',
              'minigame-host',
              'minigame-kit',
              'starbot',
              'playkit',
              'engine',
              'lib',
              'components',
            ]),
            {
              from: { element: { type: 'pybot-ide' } },
              allow: {
                to: {
                  file: {
                    categories: [
                      'engine-types',
                      'engine-constants',
                      'game-reducer',
                      'lib-persistence',
                      'shared-ui-primitives',
                    ],
                  },
                },
              },
            },
            testsMayImport('pybot', ['engine', 'game', 'lib', 'playkit', 'minigames']),
            testsMayImport('pybot-ide', [
              'engine',
              'game',
              'lib',
              'playkit',
              'components',
              'hooks',
            ]),
          ],
        },
      ],
    },
  },
  // React Compiler rules (eslint-plugin-react-hooks v7 `recommended-latest` preset) as errors
  // in production src/** only; tests and stories are fixtures/demos, not compiled app code.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/**/*.test.{ts,tsx}',
      'src/**/*.stories.{ts,tsx}',
      'src/stories/**/*.{ts,tsx}',
      'src/test/**/*.{ts,tsx}',
    ],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/config': 'error',
      'react-hooks/error-boundaries': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'react-hooks/gating': 'error',
      'react-hooks/globals': 'error',
      'react-hooks/immutability': 'error',
      'react-hooks/incompatible-library': 'error',
      'react-hooks/preserve-manual-memoization': 'error',
      'react-hooks/purity': 'error',
      'react-hooks/refs': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/set-state-in-effect': 'error',
      'react-hooks/set-state-in-render': 'error',
      'react-hooks/static-components': 'error',
      'react-hooks/unsupported-syntax': 'error',
      'react-hooks/use-memo': 'error',
      'react-hooks/void-use-memo': 'error',
    },
  },
  // Strict budgets for shared UI primitives — small single-purpose components
  {
    files: ['src/components/**/*.{ts,tsx}', 'src/minigames/**/ui/**/*.tsx'],
    rules: {
      complexity: ['error', { max: 10 }],
      'max-lines': ['error', { max: 220, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 150, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 4],
    },
  },
  // Allow useEffect in hooks layer and App.tsx (centralized tick loop)
  {
    files: ['src/hooks/**/*.{ts,tsx}', 'src/App.tsx', 'src/minigames/**/ui/use*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
  // Story files are demos and may use useEffect for demo purposes
  {
    files: ['src/stories/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
  // MiningCycle has a repeating cycle timer that's screen-specific
  {
    files: ['src/components/screens/MiningCycle.tsx'],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
  // Storybook demo files get a looser budget
  {
    files: ['src/stories/**/*.{ts,tsx}'],
    rules: {
      complexity: ['error', { max: 30 }],
      'max-lines': 'off',
      'max-lines-per-function': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 6],
    },
  },
  // Unit test files exempt from file-level line caps
  {
    files: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'max-lines': 'off',
      'max-lines-per-function': 'off',
    },
  },
  // E2E scenario specs are narrative by nature; exempt from file-level line cap
  {
    files: ['tests/e2e/*.spec.ts'],
    rules: {
      'max-lines': 'off',
    },
  },
  // Tests, stories and e2e legitimately use no-op callbacks, defensive guards and terse void
  // expressions; the strict rules that fight that style stay on for production code only.
  {
    files: [
      '**/*.test.{ts,tsx}',
      'src/stories/**/*.{ts,tsx}',
      'src/test/**/*.{ts,tsx}',
      'tests/**/*.ts',
    ],
    rules: {
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      // `expect(obj.method)` / prototype shims are normal in tests; vitest does not bind `this` there.
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  // ---- React Native iOS portability: engine, utils and pure lib helpers ----
  // Portable layers (with the shared elements further below) must stay reusable in a
  // future React Native iOS app: no browser/DOM globals, no react-dom, no in-place
  // mutation. Web APIs live in hooks, app and the lib platform adapters instead.
  ...portability.blocks,
  // ---- Determinism of minigame code: replay must give the same verdict on every engine ----
  ...minigameDeterminism.blocks,
  // ---- A game's UI never owns a game timer ----
  ...minigameUiBans.blocks,
  // ---- React Native iOS portability: shared element primitives ----
  // After the minigame UI timer bans above, whose timer globals this block supersets:
  // primitives render from props/state only, with no DOM assumptions to unwind later.
  ...portability.elementBlocks,
  // ---- Code-level restrictions for the db layer ----
  // React Native iOS portability: IndexedDB is the only store here, so a future
  // React Native iOS build swaps this layer instead of rewriting call sites.
  {
    files: ['src/db/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'localStorage',
          message: 'DB layer must not use localStorage — use IndexedDB only',
        },
        {
          name: 'sessionStorage',
          message: 'DB layer must not use sessionStorage — use IndexedDB only',
        },
      ],
    },
  },
  // ---- E2E interactions must be real: synthetic clicks skip hit-testing (P-08) ----
  {
    files: ['tests/e2e/**/*.ts'],
    plugins: {
      'no-synthetic-clicks': {
        rules: { 'no-synthetic-clicks': noSyntheticClicks },
      },
    },
    rules: {
      'no-synthetic-clicks/no-synthetic-clicks': 'error',
    },
  },
  // ---- E2E test restrictions ----
  {
    files: ['tests/e2e/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.object.name='crypto'][left.property.name='getRandomValues']",
          message:
            'Do not override crypto.getRandomValues in E2E tests. Inject a deterministic rngSeed via injectGameState(page, { rngSeed: "test-seed", starMap: null }) before page.goto("/"). See docs/e2e-testing-guide.md §3.',
        },
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.object.name='crypto'][callee.property.name='getRandomValues']",
          message:
            'Do not call crypto.getRandomValues in E2E tests. Inject a deterministic rngSeed via injectGameState instead. See docs/e2e-testing-guide.md §3.',
        },
      ],
    },
  },
  // ---- Purity of the framework-free StarBot layers ----
  // React Native iOS portability: the same device-global bans keep this layer
  // reusable in a future React Native iOS app.
  {
    files: ['src/playkit/**/*.ts', 'src/starbot/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'Date',
          'performance',
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
          'requestAnimationFrame',
          'fetch',
          'crypto',
          'localStorage',
          'sessionStorage',
          'indexedDB',
          'window',
          'document',
          'navigator',
          'Intl',
        ].map((name) => ({
          name,
          message: `${name} is not allowed in playkit/starbot: they must give the same output for the same input on every device.`,
        })),
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use createScopedRng() from src/engine/codexNaming.ts.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', 'react/*', 'react-dom/*'],
              message: 'playkit and starbot are framework-free.',
            },
            {
              group: ['@kobalte/*'],
              message: 'Use shadcn/ui + Radix primitives instead of Kobalte.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.property.name=/^(push|pop|splice|shift|unshift|sort|reverse)$/]',
          message: 'Use spread copies or .toSorted() instead of mutating arrays in place.',
        },
        {
          selector: "CallExpression[callee.property.name='toLocaleString'][arguments.length=0]",
          message: 'Pass an explicit locale. A default locale makes output differ by device.',
        },
        {
          selector:
            "CallExpression[callee.property.name='toLocaleString'][arguments.0.name='undefined']",
          message: 'Pass an explicit locale. A default locale makes output differ by device.',
        },
        {
          selector: "TSAsExpression:not([typeAnnotation.typeName.name='const'])",
          message:
            'No type assertions in playkit/starbot. Narrow with a type guard or fix the type.',
        },
        {
          selector: 'TSTypeAssertion',
          message:
            'No type assertions in playkit/starbot. Narrow with a type guard or fix the type.',
        },
      ],
    },
  },
  // playkit/preview.ts is the one playkit module that may run the reducer, always on a copy.
  {
    files: ['src/playkit/**/*.ts', 'src/starbot/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/engine/gameStateMachine',
              importNames: ['gameReducer', 'createInitialGameState'],
              message:
                'Only src/playkit/preview.ts may run the reducer. Write through dispatch(action).',
            },
          ],
          patterns: [
            {
              group: ['react', 'react-dom', 'react/*', 'react-dom/*'],
              message: 'playkit and starbot are framework-free.',
            },
            {
              group: ['@kobalte/*'],
              message: 'Use shadcn/ui + Radix primitives instead of Kobalte.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/playkit/preview.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  // ---- PyBot code: functional core, budgets, hard zeros, hook allowlist (docs/pybot/QUALITY.md) ----
  ...pybotLint.blocks,
  // ---- Vitest hygiene: no vacuous, focused, disabled or conditional tests ----
  // (no-conditional-expect has 44 findings in older tests, so it guards the new layers only)
  {
    files: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
    plugins: { vitest },
    rules: {
      'vitest/no-focused-tests': 'error',
      'vitest/no-disabled-tests': 'error',
      'vitest/no-identical-title': 'error',
      'vitest/no-commented-out-tests': 'error',
      'vitest/valid-title': 'error',
      'vitest/valid-expect': ['error', { maxArgs: 2 }],
      'vitest/expect-expect': [
        'error',
        { assertFunctionNames: ['expect', 'expect*', 'assert*', 'fc.assert', 'testThreshold'] },
      ],
      'vitest/no-conditional-tests': 'error',
    },
  },
  {
    files: ['src/playkit/**/*.test.ts', 'src/starbot/**/*.test.ts', 'scripts/guards/**/*.test.mjs'],
    plugins: { vitest },
    rules: { 'vitest/no-conditional-expect': 'error' },
  },
  // ---- Strict accessibility rules for the chat and drawer components (GRD-039). ----
  {
    files: ['src/components/layout/drawer/**/*.tsx', 'src/starbot/**/*.tsx'],
    ignores: ['**/*.test.tsx'],
    plugins: { 'jsx-a11y': jsxA11y },
    rules: {
      ...jsxA11y.configs.strict.rules,
      'jsx-a11y/no-autofocus': 'error',
    },
  },
  // ---- Only the Announcer creates live regions (GRD-038). The allow list holds the
  // screens that had one before sb (D-008); the Announcer joins it in W10. ----
  {
    files: ['src/starbot/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/**/*.stories.{ts,tsx}'],
    plugins: {
      'announcer-ownership': {
        rules: { 'announcer-ownership': announcerOwnership },
      },
    },
    rules: {
      'announcer-ownership/announcer-ownership': [
        'error',
        {
          allow: [
            'components/elements/HelpBar.tsx',
            'components/lander/LanderOutcome.tsx',
            'components/layout/drawer/ChatTab.tsx',
            'components/layout/drawer/NavTab.tsx',
            'components/layout/PwaUpdateBanner.tsx',
            'components/probes/ProbeLaunchPanel.tsx',
            'components/screens/OrbitingScreen.tsx',
          ],
        },
      ],
    },
  },
  // Tests and Storybook demos may log.
  {
    files: ['src/**/*.test.{ts,tsx}', 'src/stories/**/*.{ts,tsx}'],
    rules: { 'no-console': 'off' },
  },
  // JavaScript/JSX files (non-TypeScript)
  {
    files: ['**/*.{js,jsx}'],
    plugins: {
      react,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
    },
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
    },
  },
  eslintConfigPrettier
);
