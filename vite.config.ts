import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { VitePWA } from 'vite-plugin-pwa';
import { resolveBundleBase } from './src/lib/bundleBase.ts';
import {
  PWA_BASE_PATH,
  buildPwaManifest,
  navigateFallbackDenylist,
} from './src/lib/pwaManifest.ts';
import { TimingShardSequencer } from './src/test/shardSequencer.ts';
import { currentVersion } from './scripts/version/derivedVersion.mjs';

/** True for `vitest run --coverage`: v8 instrumentation slows hot loops, so wall-clock SLAs relax. */
const coverageRun = process.argv.includes('--coverage');

/**
 * True for one Vitest project's slice of a CI coverage run (the Engine and UI jobs). The slice
 * covers only part of the code, so the floors are checked once, on the merged report.
 */
const partialCoverageRun = process.env.VITEST_PARTIAL_COVERAGE === '1';

const base = resolveBundleBase(
  process.env.BUNDLE_BASE,
  process.env.NODE_ENV === 'production' ? PWA_BASE_PATH : '/'
);

/**
 * The version the game shows. A release bundle names its tag (scripts/bundle/build.mjs); every
 * other build derives it from git, and one without history shows the package.json baseline.
 */
const appVersion =
  process.env.VITE_APP_VERSION?.trim() ||
  currentVersion({ cwd: import.meta.dirname, fallbackToBaseline: true });

/** Per-glob coverage floors, checked on a whole-suite coverage report. */
const COVERAGE_FLOORS = {
  // The framework-free StarBot layers carry their own floor (TST-005).
  'src/playkit/**': { lines: 90, branches: 85 },
  'src/starbot/**': { lines: 90, branches: 85 },
  // PyBot core: 95% lines in the VM and grammar glue, 90% elsewhere (docs/pybot/TESTING.md).
  'src/pybot/{vm,grammar}/**': { lines: 95, branches: 90 },
  'src/pybot/**': { lines: 90, branches: 85 },
  // Minigame floors sit at the values measured when PR A6 landed (PR A6); raise them, never lower them.
  'src/engine/minigames/**': { lines: 100, branches: 99 },
  'src/minigames/index.ts': { lines: 100, branches: 99 },
  'src/minigames/*/{sim,def,types,constants}.ts': { lines: 100, branches: 99 },
  'src/engine/gameStateMachine.minigames.ts': { lines: 100, branches: 90 },
  'src/engine/gameStateMachine.lander.ts': { lines: 100, branches: 100 },
  'src/hooks/useMinigame*.ts': { lines: 100, branches: 100 },
  'src/minigames/mining-probe-lander/ui/useLander*.ts': { lines: 98, branches: 91 },
  'src/minigames/mining-probe-lander/ui/Lander{Briefing,Canvas,Outcome,Telemetry,Thrusters}.tsx': {
    lines: 100,
    branches: 75,
  },
  'src/minigames/signal-jammer/ui/jammerView.ts': { lines: 100, branches: 100 },
  'src/minigames/mining-probe-lander/ui/landerView.ts': { lines: 100, branches: 100 },
  'src/minigames/mining-probe-lander/ui/landerDraw.ts': { lines: 100, branches: 100 },
  'src/minigames/mining-probe-lander/ui/LanderContainer.tsx': { lines: 91, branches: 66 },
  'src/minigames/signal-jammer/ui/PirateEncounterContainer.tsx': {
    lines: 100,
    branches: 100,
  },
};

/** Slow suites run only when a change touches engine code (scripts/classify-changes.mjs). */
const SLOW_TEST_EXCLUDE = process.env.RUN_SLOW_TESTS === '1' ? [] : ['src/**/*.slow.test.ts'];

/** Full-game playthroughs (the endgame bot, the chat-only win) run only in the nightly Playthroughs workflow. */
const PLAYTHROUGH_EXCLUDE =
  process.env.RUN_PLAYTHROUGHS === '1' ? [] : ['src/**/*.playthrough.test.ts'];

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 'prompt': a new service worker waits until the player taps Reload (see PwaUpdateBanner),
      // so a session is never reloaded mid-run. Registration is manual in src/main.tsx.
      registerType: 'prompt',
      injectRegister: false,
      manifest: buildPwaManifest(base),
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Serve the precached shell for any in-scope navigation (offline cold start).
        navigateFallback: `${base}index.html`,
        // The other parts of the bundle and the other channels are deployed under this base.
        navigateFallbackDenylist: navigateFallbackDenylist(base),
        // Workbox deletes every precache whose name contains this scope, and the cache names of
        // nested scopes (dev/, prod/<version>/) do, so cleanup would empty their offline caches.
        cleanupOutdatedCaches: false,
        // On-device voice loads its scripts from version-pinned jsDelivr URLs; keeping them lets
        // voice start offline once the model is on the device (the model has its own cache).
        runtimeCaching: [
          {
            urlPattern:
              /^https:\/\/cdn\.jsdelivr\.net\/npm\/(?:@huggingface\/transformers|onnxruntime-web)@[^/]+\/dist\/[^/]+\.m?js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'voice-runtime',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 8 },
            },
          },
        ],
      },
      // Dev server stays service-worker free (`dev-dist` is never generated).
      devOptions: { enabled: false },
    }),
  ],
  base,
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
  },
  build: {
    outDir: 'dist',
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    globals: false,
    env: { COVERAGE_RUN: coverageRun ? '1' : '' },
    sequence: { sequencer: TimingShardSequencer },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.stories.{ts,tsx}',
        'src/pybot/**/*.generated.ts',
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/test/**',
      ],
      reportOnFailure: true,
      thresholds: partialCoverageRun ? undefined : COVERAGE_FLOORS,
    },
    projects: [
      {
        // Pure logic + SSR contract tests: fast Node environment.
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
          exclude: [
            'src/app/**/*.test.tsx',
            'src/components/**/*.test.tsx',
            'src/App.*.test.tsx',
            'src/hooks/**/*.test.tsx',
            'src/minigames/**/*.test.tsx',
            'src/stories/**/*.test.tsx',
            'src/pybot-ide/**/*.test.tsx',
            ...SLOW_TEST_EXCLUDE,
            ...PLAYTHROUGH_EXCLUDE,
          ],
          // Coverage runs on a shared runner stretch fast-check and game suites past 30 s.
          testTimeout: 60_000,
        },
      },
      {
        // React Testing Library component tests: isolated jsdom DOM.
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: [
            'src/app/**/*.test.tsx',
            'src/components/**/*.test.tsx',
            'src/App.*.test.tsx',
            'src/hooks/**/*.test.tsx',
            'src/minigames/**/*.test.tsx',
            'src/stories/**/*.test.tsx',
            'src/pybot-ide/**/*.test.tsx',
          ],
          setupFiles: ['src/test/setupDom.ts'],
          // The jsdom default (5 s) is too tight for UI flows under coverage load.
          testTimeout: 15_000,
        },
      },
    ],
  },
});
