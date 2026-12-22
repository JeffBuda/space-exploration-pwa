import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright config for the app-ci gate: true end-to-end journeys against the
 * built PWA (`vite preview`, :4173) — gameplay loops, IndexedDB persistence,
 * offline wake and PWA cache behavior, plus a few browser-only layout/API
 * checks. Component rendering, copy, WIP gating and per-control wiring live in
 * fast Vitest + React Testing Library tests (`src/**\/*.test.tsx`), not here.
 *
 * Storybook audits (axe + elemental UI) have their own config:
 * `playwright.storybook.config.ts` (so app runs never boot Storybook).
 */
export const BASE_USE = {
  ...devices['iPhone 14'],
  headless: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  trace: 'on-first-retry',
  screenshot: 'only-on-failure',
  // Recording video for every test costs measurable CPU under parallel
  // workers; the retry trace + failure screenshot carry the diagnostics.
  video: 'on-first-retry',
} as const;

// The preview port is the only knob (E2E_PORT) so a stale server on 4173 can't hijack a local run.
const APP_PORT = process.env.E2E_PORT ?? '4173';
const APP_URL = `http://localhost:${APP_PORT}/space-exploration-pwa/`;
const APP_MATCH = [
  'tests/e2e/uat-core-loops.spec.ts',
  'tests/e2e/upgrade-compatibility.spec.ts',
  'tests/e2e/browser-controls.spec.ts',
  'tests/e2e/drawer-height-toggle.spec.ts',
  'tests/e2e/layout-audit.spec.ts',
  'tests/e2e/job-board.spec.ts',
  'tests/e2e/bank-loans.spec.ts',
  'tests/e2e/chat-keyboard.spec.ts',
  'tests/e2e/debug-log.spec.ts',
  'tests/e2e/lander-layout.spec.ts',
  'tests/e2e/probes.spec.ts',
  'tests/e2e/developer-practice-launch.spec.ts',
  'tests/e2e/developer-demo-journey.spec.ts',
  'tests/e2e/market.spec.ts',
  'tests/e2e/lane-intel.spec.ts',
  'tests/e2e/map-layout.spec.ts',
  'tests/e2e/map-sheets.spec.ts',
  'tests/e2e/pybot-mobile-desktop.spec.ts',
  'tests/e2e/mobile-viewport.spec.ts',
  'tests/e2e/iphone15-full-height.spec.ts',
  'tests/e2e/route-risk.spec.ts',
  'tests/e2e/pirate-stakes.spec.ts',
  'tests/e2e/codex-advisor.spec.ts',
  'tests/e2e/desktop-layout.spec.ts',
  'tests/e2e/desktop-button-width.spec.ts',
  'tests/e2e/desktop-a11y.spec.ts',
  'tests/e2e/hud-geometry.spec.ts',
  'tests/e2e/next-strip.spec.ts',
  'tests/e2e/endgame.spec.ts',
  'tests/e2e/spaceport-hub.spec.ts',
  'tests/e2e/undock-password-gate.spec.ts',
  'tests/e2e/star-map-zoom.spec.ts',
  'tests/e2e/star-map-zoom-tiers.spec.ts',
  'tests/e2e/chaos.spec.ts',
  'tests/e2e/accessibility-app.spec.ts',
  'tests/e2e/type-floor.spec.ts',
  'tests/e2e/determinism.spec.ts',
  'tests/e2e/minigame-registry.spec.ts',
  'tests/e2e/minigame-fullscreen.spec.ts',
  'tests/e2e/celestial-parity.spec.ts',
  'tests/e2e/game-tab-developer-panel.spec.ts',
  'tests/e2e/critical-content.spec.ts',
];

/**
 * WebKit runs the iOS/Safari-sensitive specs (PWA/SW lifecycle, multi-store upgrades,
 * iOS viewport/safe-area/keyboard, touch/drawer geometry, SVG/Canvas rendering, core loops
 * and stress). Desktop-only specs, WCAG axe audits, and engine-agnostic feature journeys run
 * once on Chromium so the suite stays fast without sacrificing WebKit coverage.
 */
const WEBKIT_APP_MATCH = [
  'tests/e2e/uat-core-loops.spec.ts',
  'tests/e2e/upgrade-compatibility.spec.ts',
  'tests/e2e/iphone15-full-height.spec.ts',
  'tests/e2e/mobile-viewport.spec.ts',
  'tests/e2e/chat-keyboard.spec.ts',
  'tests/e2e/layout-audit.spec.ts',
  'tests/e2e/drawer-height-toggle.spec.ts',
  'tests/e2e/pybot-mobile-desktop.spec.ts',
  'tests/e2e/chaos.spec.ts',
  'tests/e2e/celestial-parity.spec.ts',
  'tests/e2e/lander-layout.spec.ts',
  'tests/e2e/type-floor.spec.ts',
];

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Fail fast: one retry in CI (flake guard), none locally; stop a doomed CI run early.
  retries: process.env.CI ? 1 : 0,
  maxFailures: process.env.CI ? 5 : undefined,
  // CI runners expose 4 cores and the UAT job is sharded across runners
  // (.github/workflows/ci.yml), so 3 workers per runner keeps tests parallel
  // without starving the preview server and the main runner process.
  workers: process.env.CI ? 3 : undefined,
  // The HTML report is a local convenience; generating it in CI only adds
  // seconds at the end of a run whose failures are already uploaded as
  // test-results artifacts. List output stays (it is the CI log).
  reporter: process.env.CI
    ? [['list']]
    : [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  timeout: 30_000,
  globalTimeout: 10 * 60_000,
  expect: { timeout: 5_000 },
  use: { ...BASE_USE, baseURL: APP_URL },
  projects: [
    // BASE_USE spreads the iPhone 14 preset, whose default browser is WebKit: pin each engine.
    {
      name: 'chromium-app-ci',
      use: { ...BASE_USE, browserName: 'chromium', baseURL: APP_URL },
      testMatch: APP_MATCH,
    },
    {
      name: 'webkit-app-ci',
      use: { ...BASE_USE, browserName: 'webkit', baseURL: APP_URL },
      testMatch: WEBKIT_APP_MATCH,
    },
  ],
  webServer: {
    // Serve the already-built dist/ directly: no `npm run build` (or npm
    // wrapper overhead) inside Playwright startup. --strictPort stops Vite
    // silently moving to another port behind baseURL's back.
    command: `npx vite preview --port ${APP_PORT} --strictPort`,
    url: APP_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
