/**
 * React Native iOS portability boundaries, shared by eslint.config.js and its own test.
 * Portable layers must not touch browser/DOM APIs that a future React Native iOS app
 * would not have, so the engine, utils, pure lib helpers and shared elements stay
 * reusable there. Platform adapters stay in src/hooks, src/app and the named
 * adapter modules of src/lib; flat config replaces a rule's options instead of
 * merging them, so each block below repeats every global entry it supersedes.
 */

// React Native iOS portability: browser/DOM and device globals with no React Native
// equivalent. Values such as time, storage and randomness reach portable code as
// parameters or injected ports, never through these globals.
const PORTABLE_GLOBALS = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'XMLHttpRequest',
  'WebSocket',
  'fetch',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'Date',
  'performance',
  'crypto',
  'Intl',
];

const TIMER_GLOBALS = [
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'setTimeout',
  'setInterval',
];

// React Native iOS portability: lib modules that are the platform seam (persistence,
// downloads, device info, service worker, frame source, schedulers). Only these may
// touch browser APIs; every other lib module stays portable.
const LIB_PLATFORM_ADAPTERS = [
  'src/lib/persistence.ts',
  'src/lib/logStorage.ts',
  'src/lib/minigameLogStore.ts',
  'src/lib/copilotPrefsStore.ts',
  'src/lib/downloadFile.ts',
  'src/lib/shareOrDownload.ts',
  'src/lib/deviceInfo.ts',
  'src/lib/frameSource.ts',
  'src/lib/registerServiceWorker.ts',
  'src/lib/saveScheduler.ts',
  'src/lib/viewportTrace.ts',
  'src/lib/debugLog.ts',
  'src/lib/localTime.ts',
  'src/lib/copilotClockPlanner.ts',
  'src/lib/copilotTranscript.ts',
  'src/lib/secureRandom.ts',
  'src/lib/pybotLibrary.ts',
  'src/lib/pybotConsole.ts',
];

const banGlobal = (name) => ({
  name,
  message: TIMER_GLOBALS.includes(name)
    ? `${name} is not allowed in portable layers for React Native iOS portability: use FrameSource from src/lib/frameSource.ts, and let the engine own time.`
    : `${name} is not allowed here for React Native iOS portability: this layer must stay reusable in a React Native iOS app, so browser/DOM APIs live in hooks, app or a lib platform adapter.`,
});

const TESTS = ['src/**/*.test.{ts,tsx}'];

/** Blocks placed before the minigame determinism blocks, which supersede them for minigame trees. */
const blocks = [
  // React Native iOS portability: engine and utils are pure, immutable and platform-free.
  {
    files: ['src/engine/**/*.ts', 'src/utils/**/*.{ts,tsx}'],
    ignores: TESTS,
    rules: {
      'no-param-reassign': ['error', { props: true }],
      'no-restricted-globals': ['error', ...PORTABLE_GLOBALS.map(banGlobal)],
      // React Native iOS portability: repeats the project-wide property bans (this
      // block replaces them for these files) so Math.random stays unreachable here.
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
      // React Native iOS portability: repeats the project-wide import bans (this
      // block replaces them for these files) and adds react-dom, which a React
      // Native iOS app would not have.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'solid-js', message: 'This project uses React 18+, not SolidJS.' },
            { name: 'corvu', message: 'Use Vaul (Drawer) + shadcn/ui instead of Corvu.' },
            {
              name: 'react-dom',
              message:
                'react-dom is not allowed in engine/utils for React Native iOS portability: portable code must not depend on the web DOM renderer.',
            },
          ],
          patterns: [
            { group: ['react-dom/*'], message: 'react-dom is not allowed in engine/utils.' },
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
          message:
            'Portable functions must be pure and immutable. Use spread copies or .toSorted() instead of mutating arrays in place.',
        },
      ],
    },
  },
  // React Native iOS portability: pure lib helpers stay free of browser/DOM globals;
  // the named adapter modules above are the seam where web APIs are replaced later.
  {
    files: ['src/lib/**/*.{ts,tsx}'],
    ignores: [...TESTS, ...LIB_PLATFORM_ADAPTERS],
    rules: {
      'no-restricted-globals': ['error', ...PORTABLE_GLOBALS.map(banGlobal)],
    },
  },
];

/**
 * Shared element primitives. Placed after the minigame UI timer bans in
 * eslint.config.js, so its global list is a superset of those timer bans.
 */
// React Native iOS portability: shared primitives render from props/state only, so
// they can be reused by a future React Native iOS UI without DOM assumptions.
const elementBlocks = [
  {
    files: ['src/components/elements/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', ...PORTABLE_GLOBALS.map(banGlobal)],
    },
  },
];

module.exports = { blocks, elementBlocks, LIB_PLATFORM_ADAPTERS, PORTABLE_GLOBALS };
