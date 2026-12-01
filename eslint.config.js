import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactRefresh from 'eslint-plugin-react-refresh';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';
import eslintConfigPrettier from 'eslint-config-prettier';
import noDuplicateComponentNames from './eslint-rules/no-duplicate-component-names.js';

export default tseslint.config(
  {
    ignores: [
      'dist',
      'storybook-static',
      'node_modules',
      'playwright-report',
      'test-results',
      'dev-dist',
      '*.config.*',
      '.storybook',
      '.github/tests',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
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
    },
    settings: {
      react: { version: '18.3' },
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
        },
      },
      'boundaries/elements': [
        { type: 'app', pattern: 'src/App.tsx', mode: 'full' },
        { type: 'app', pattern: 'src/main.tsx', mode: 'full' },
        { type: 'engine', pattern: 'src/engine/**' },
        { type: 'db', pattern: 'src/db/**' },
        { type: 'lib', pattern: 'src/lib/**' },
        { type: 'utils', pattern: 'src/utils/**' },
        { type: 'hooks', pattern: 'src/hooks/**' },
        { type: 'components', pattern: 'src/components/**' },
        { type: 'stories', pattern: 'src/stories/**' },
        { type: 'e2e', pattern: 'tests/e2e/**' },
      ],
      'boundaries/files': [{ category: 'test', pattern: 'src/**/*.test.{ts,tsx}' }],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react-refresh/only-export-components': ['error', { allowConstantExport: true }],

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
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],

      // ---- SOLID / single-purpose & file-size budgets ----
      complexity: ['error', { max: 20 }],
      'max-lines': ['warn', { max: 350, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 5],
      'no-duplicate-imports': 'error',
      'no-duplicate-component-names/no-duplicate-component-names': 'error',

      // ---- React & iOS PWA guardrails ----
      'react/jsx-key': 'error',
      'react/jsx-no-duplicate-props': 'error',
      'react/no-unstable-nested-components': 'error',
      'react/self-closing-comp': 'error',
      'react/jsx-no-leaked-render': 'warn',
      'no-alert': 'error',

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
            'Math.random() is banned project-wide. Use crypto.getRandomValues() for entropy, or createSeededRNG() from src/utils/rng.ts for deterministic randomness.',
        },
        {
          object: 'window',
          property: 'setInterval',
          message:
            'window.setInterval is banned due to iOS Safari background throttling. Use requestAnimationFrame + timestamp deltas.',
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
            {
              from: { element: { type: 'engine' } },
              disallow: {
                to: {
                  element: { types: ['db', 'hooks', 'components', 'stories'] },
                },
              },
            },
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
              from: { element: { type: 'components' }, file: { categories: '!test' } },
              disallow: {
                to: { element: { types: ['engine', 'db'] } },
              },
            },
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
          ],
        },
      ],
    },
  },
  // Strict budgets for shared UI primitives — small single-purpose components
  {
    files: ['src/components/**/*.{ts,tsx}'],
    rules: {
      complexity: ['error', { max: 10 }],
      'max-lines': ['warn', { max: 220, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 100, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 4],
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
  // ---- Code-level restrictions & immutability for the engine layer ----
  {
    files: ['src/engine/**/*.ts'],
    ignores: ['src/engine/**/*.test.ts'],
    rules: {
      'no-param-reassign': ['error', { props: true }],
      'no-restricted-globals': [
        'error',
        {
          name: 'localStorage',
          message: 'Engine must not use localStorage — use IndexedDB via db layer',
        },
        {
          name: 'sessionStorage',
          message: 'Engine must not use sessionStorage — use IndexedDB via db layer',
        },
        {
          name: 'window',
          message: 'Engine must not access window — the engine layer must be pure',
        },
        {
          name: 'document',
          message: 'Engine must not access document — the engine layer must be pure',
        },
        {
          name: 'Date',
          message: 'Engine must not use Date — pass currentTime as a parameter for determinism',
        },
        {
          name: 'setInterval',
          message: 'Engine must not use setInterval — use pure timestamp deltas',
        },
      ],
      'no-restricted-syntax': [
        'warn',
        {
          selector:
            'CallExpression[callee.property.name=/^(push|pop|splice|shift|unshift|sort|reverse)$/]',
          message:
            'Engine functions must be pure and immutable. Use spread copies or .toSorted() instead of mutating arrays in place.',
        },
      ],
    },
  },
  // ---- Code-level restrictions for the db layer ----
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
