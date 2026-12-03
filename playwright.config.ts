import { defineConfig, devices } from '@playwright/test';

// ── Fast fail & parallelism settings for the app CI gate ──────────────────────
const APP_CI_USE = {
  ...devices['iPhone 14'],
  baseURL: 'http://localhost:4173/space-exploration-pwa/',
  headless: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  trace: 'on-first-retry',
  screenshot: 'only-on-failure',
  video: 'retain-on-failure',
};

const STORYBOOK_AUDIT_USE = {
  ...devices['iPhone 14'],
  baseURL: 'http://localhost:6006',
  headless: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  trace: 'on-first-retry',
  screenshot: 'only-on-failure',
  video: 'retain-on-failure',
};

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report' }]],
  timeout: 30000,
  expect: {
    timeout: 10000,
  },
  use: {
    ...APP_CI_USE,
  },
  projects: [
    // ──────────────────────────────────────────────────────────────────────
    // Project 1 — app-ci: fast gate against the built PWA (vite preview, :4173).
    // Runs UAT core loops on Chromium + WebKit iOS Portrait (390×844).
    // ──────────────────────────────────────────────────────────────────────
    {
      name: 'chromium-app-ci',
      use: { ...APP_CI_USE },
      testMatch: [
        'tests/e2e/uat-core-loops.spec.ts',
        'tests/e2e/verified-controls.spec.ts',
        'tests/e2e/capture-screenshots.spec.ts',
      ],
    },
    {
      name: 'webkit-app-ci',
      use: { ...APP_CI_USE },
      testMatch: ['tests/e2e/uat-core-loops.spec.ts', 'tests/e2e/verified-controls.spec.ts'],
    },

    // ──────────────────────────────────────────────────────────────────────
    // Project 2 — storybook-audit: accessibility + elemental UI against
    // Storybook (:6006). Only boots Storybook when this project is invoked.
    // ──────────────────────────────────────────────────────────────────────
    {
      name: 'chromium-storybook-audit',
      use: { ...STORYBOOK_AUDIT_USE },
      testMatch: ['tests/e2e/accessibility.spec.ts', 'tests/e2e/elemental-ui.spec.ts'],
      timeout: 120000,
    },
    {
      name: 'webkit-storybook-audit',
      use: { ...STORYBOOK_AUDIT_USE },
      testMatch: ['tests/e2e/accessibility.spec.ts', 'tests/e2e/elemental-ui.spec.ts'],
      timeout: 120000,
    },
  ],
  webServer: [
    {
      // Serves the storybook-audit project. Kept separate so app-ci runs do
      // not have to wait for Storybook to build/boot on every deploy.
      command: 'npm run storybook -- --ci',
      url: 'http://localhost:6006',
      reuseExistingServer: !process.env.CI,
      timeout: 300000,
    },
    {
      // Serves the app-ci project against the built PWA.
      command: 'npm run preview -- --port 4173',
      url: 'http://localhost:4173/space-exploration-pwa/',
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
  ],
});
