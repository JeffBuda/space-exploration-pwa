/**
 * PyBot lint blocks (docs/pybot/QUALITY.md, docs/pybot/SAFETY.md). eslint.config.js spreads `blocks`;
 * src/test/pybotLint.test.ts proves every rule with a must-fail and a must-pass fixture.
 *
 * Every block is scoped to PyBot paths, so the rules are inert elsewhere. Later blocks replace an
 * earlier rule's options for the files they match, so each `no-restricted-*` list repeats the
 * repository's stack bans.
 */
const functional = require('eslint-plugin-functional').default;

const SUPPRESSION_COMMENT = /^\s*(eslint-disable|v8 ignore|c8 ignore|istanbul ignore)/;

/** Hard zero: no suppression comment of any kind in PyBot code, tests included. */
const noSuppressions = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      suppressed:
        'PyBot code allows no suppression comments (docs/pybot/QUALITY.md). Fix the code, or ask the owner for a lint/ change.',
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (SUPPRESSION_COMMENT.test(comment.value)) {
            context.report({ loc: comment.loc, messageId: 'suppressed' });
          }
        }
      },
    };
  },
};

const PLUGINS = { functional, pybot: { rules: { 'no-suppressions': noSuppressions } } };

/** Globs for the PyBot trees (docs/pybot/SAFETY.md, territory). */
const CORE_FILES = ['src/pybot/**/*.{ts,tsx}'];
const IDE_FILES = ['src/pybot-ide/**/*.{ts,tsx}', 'pybot-ide/**/*.{ts,tsx}'];
const CODE_FILES = [...CORE_FILES, ...IDE_FILES];
const TEST_FILES = [
  'src/pybot/**/*.test.{ts,tsx}',
  'src/pybot-ide/**/*.test.{ts,tsx}',
  'pybot-ide/**/*.test.{ts,tsx}',
  'tests/pybot/**/*.ts',
];
const HARD_ZERO_FILES = [...CODE_FILES, 'tests/pybot/**/*.ts'];
const TEST_GLOBS = ['**/*.test.{ts,tsx}', 'tests/pybot/**'];
/** The Peggy-generated parser is excluded by path and proved by regeneration (PB-121). */
const GENERATED_GLOBS = ['src/pybot/**/*.generated.ts'];
/** The IDE shell: the one place for I/O (PB-124). */
const SHELL_FILES = ['pybot-ide/main.tsx', 'src/pybot-ide/io/**/*.{ts,tsx}'];
const VM_FILES = ['src/pybot/vm/**/*.ts'];

const PURE_GLOBALS = [
  'Date',
  'performance',
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'queueMicrotask',
  'globalThis',
  'self',
  'Intl',
];
const DEVICE_GLOBALS = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'fetch',
  'crypto',
  'XMLHttpRequest',
  'WebSocket',
  'Worker',
  'postMessage',
  'location',
  'history',
];

const globalBan = (name) => ({
  name,
  message: `${name} is not allowed in PyBot code: a script must give the same output for the same input (docs/pybot/SAFETY.md).`,
});

const SYNTAX_BANS = [
  {
    selector: 'TSEnumDeclaration',
    message: 'PyBot uses const objects and unions, not enums (docs/pybot/QUALITY.md).',
  },
  {
    selector: 'TSModuleDeclaration',
    message: 'PyBot uses modules, not namespaces (docs/pybot/QUALITY.md).',
  },
  {
    selector: 'ExportDefaultDeclaration',
    message: 'PyBot uses named exports only (docs/pybot/QUALITY.md).',
  },
];

const ASYNC_BANS = [
  {
    selector: 'FunctionDeclaration[async=true]',
    message: 'PyBot code is synchronous: no async functions (docs/pybot/SAFETY.md).',
  },
  {
    selector: 'FunctionExpression[async=true]',
    message: 'PyBot code is synchronous: no async functions (docs/pybot/SAFETY.md).',
  },
  {
    selector: 'ArrowFunctionExpression[async=true]',
    message: 'PyBot code is synchronous: no async functions (docs/pybot/SAFETY.md).',
  },
  {
    selector: 'AwaitExpression',
    message: 'PyBot code is synchronous: no await (docs/pybot/SAFETY.md).',
  },
  {
    selector: 'ImportExpression',
    message: 'PyBot code has no dynamic import() (docs/pybot/SAFETY.md).',
  },
];

const REACT_NAMESPACE_BANS = [
  {
    selector: "ImportDeclaration[source.value='react'] > ImportDefaultSpecifier",
    message:
      'Import the allowed React names by name, not a default import (docs/pybot/QUALITY.md).',
  },
  {
    selector: "ImportDeclaration[source.value='react'] > ImportNamespaceSpecifier",
    message:
      'Import the allowed React names by name, not a namespace import (docs/pybot/QUALITY.md).',
  },
  {
    selector: "MemberExpression[object.name='React']",
    message: 'Use a named import of an allowed hook, not React.<name> (docs/pybot/QUALITY.md).',
  },
];

/** The stack bans of eslint.config.js, repeated because a later block replaces the options. */
const STACK_PATHS = [
  { name: 'solid-js', message: 'This project uses React 18+, not SolidJS.' },
  { name: 'corvu', message: 'Use Vaul (Drawer) + shadcn/ui instead of Corvu.' },
];
const STACK_PATTERNS = [
  {
    group: ['@kobalte/*'],
    message: 'Use shadcn/ui + Radix primitives instead of Kobalte.',
  },
];

const CORE_IMPORT_PATTERNS = [
  {
    regex:
      '^@/(components|hooks|app|game|minigames|stories|db|starbot|pybot-ide|test)(/|$)|^@/(App|main)$|^@/engine/(?!(constants|mapTypes|commands)$|.*\\.types$)|^@/lib/(?!(records|noop)$)',
    message:
      'PyBot may import engine types and constants, the command registry, src/playkit, lib/records and lib/noop only (docs/pybot/SAFETY.md).',
  },
  {
    regex: '^(?!\\.|@/)',
    message:
      'PyBot code is pure: it imports no npm package and no node: builtin (docs/pybot/SAFETY.md).',
  },
];

const IDE_IMPORT_PATTERNS = [
  {
    regex:
      '^@/(hooks|app|minigames|stories|db|starbot|playkit|test)(/|$)|^@/(App|main)$|^@/components/(?!(elements|ui)(/|$))|^@/engine/(?!(constants|mapTypes)$|.*\\.types$)|^@/lib/(?!persistence$)|^@/game/(?!gameReducer$)',
    message:
      'The PyBot IDE may import pybot, components/elements, components/ui, game/gameReducer, lib/persistence and engine types and constants only (docs/pybot/SAFETY.md).',
  },
  {
    regex: '^(?!\\.|@/|react$|react-dom(/|$)|@codemirror/|@lezer/)',
    message: 'The PyBot IDE may import React, react-dom, CodeMirror and @lezer packages only.',
  },
  {
    group: ['react'],
    importNamePattern:
      '^(?!(use|useReducer|useState|useSyncExternalStore|useId)$)use|^(?:memo|forwardRef|createContext)$',
    allowTypeImports: true,
    message:
      'Only useReducer, useState, useSyncExternalStore, use and useId are allowed; memo, forwardRef and context are not (docs/pybot/QUALITY.md, PB-110).',
  },
];

const importBans = (patterns) => ({
  'no-restricted-imports': [
    'error',
    { paths: STACK_PATHS, patterns: [...STACK_PATTERNS, ...patterns] },
  ],
});

const budgets = {
  'functional/no-let': 'error',
  'functional/immutable-data': 'error',
  'functional/prefer-readonly-type': 'error',
  'functional/prefer-immutable-types': [
    'error',
    {
      enforcement: 'None',
      parameters: { enforcement: 'ReadonlyDeep' },
      returnTypes: { enforcement: 'ReadonlyDeep' },
    },
  ],
  'functional/no-classes': 'error',
  'functional/no-this-expressions': 'error',
  'functional/no-throw-statements': 'error',
  'functional/no-try-statements': 'error',
  'functional/no-loop-statements': 'error',
  'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
  complexity: ['error', { max: 8 }],
  'max-depth': ['error', 3],
  'max-lines': ['error', { max: 250, skipBlankLines: true, skipComments: true }],
  'max-params': ['error', 4],
  'no-nested-ternary': 'error',
  'no-param-reassign': ['error', { props: true }],
};

const hardZeros = {
  '@typescript-eslint/ban-ts-comment': [
    'error',
    { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': true },
  ],
  '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-non-null-assertion': 'error',
  '@typescript-eslint/switch-exhaustiveness-check': 'error',
  'pybot/no-suppressions': 'error',
};

const blocks = [
  { ignores: GENERATED_GLOBS },
  { files: HARD_ZERO_FILES, plugins: PLUGINS, rules: hardZeros },
  {
    files: CODE_FILES,
    ignores: TEST_GLOBS,
    rules: {
      ...budgets,
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-globals': ['error', ...[...PURE_GLOBALS, ...DEVICE_GLOBALS].map(globalBan)],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Math.random() is not allowed in PyBot code (docs/pybot/SAFETY.md).',
        },
      ],
      'no-restricted-syntax': ['error', ...SYNTAX_BANS, ...ASYNC_BANS, ...REACT_NAMESPACE_BANS],
    },
  },
  {
    files: CORE_FILES,
    ignores: TEST_GLOBS,
    rules: importBans(CORE_IMPORT_PATTERNS),
  },
  {
    files: IDE_FILES,
    ignores: TEST_GLOBS,
    rules: {
      ...importBans(IDE_IMPORT_PATTERNS),
      'react/no-array-index-key': 'error',
      'react/no-danger': 'error',
      'react/jsx-no-useless-fragment': 'error',
    },
  },
  {
    files: SHELL_FILES,
    rules: {
      'no-restricted-globals': ['error', ...PURE_GLOBALS.map(globalBan)],
      'no-restricted-syntax': ['error', ...SYNTAX_BANS, ...REACT_NAMESPACE_BANS],
    },
  },
  {
    files: TEST_FILES,
    rules: {
      'no-restricted-globals': ['error', ...PURE_GLOBALS.map(globalBan)],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message:
            'Math.random() is not allowed in tests: use a seeded generator (docs/pybot/TESTING.md).',
        },
      ],
    },
  },
  {
    files: ['src/pybot/vm/meter.ts'],
    rules: { 'functional/no-let': 'off', 'functional/immutable-data': 'off' },
  },
  { files: ['src/pybot/vm/fault.ts'], rules: { 'functional/no-throw-statements': 'off' } },
  { files: ['src/pybot/vm/run.ts'], rules: { 'functional/no-try-statements': 'off' } },
  { files: VM_FILES, rules: { 'functional/no-loop-statements': 'off' } },
];

module.exports = { blocks, GENERATED_GLOBS, PURE_GLOBALS, DEVICE_GLOBALS, TEST_FILES, CODE_FILES };
