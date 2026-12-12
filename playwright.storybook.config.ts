import { defineConfig } from '@playwright/test';
import base, { BASE_USE } from './playwright.config';

/**
 * Storybook audit config: axe accessibility + elemental UI checks against the
 * Storybook dev server (:6006). Kept separate from the app-ci config so the
 * fast app gate never waits for Storybook to boot.
 */
const STORYBOOK_URL = `http://localhost:${process.env.STORYBOOK_PORT ?? '6006'}`;
const AUDIT_MATCH = [
  'tests/e2e/accessibility.spec.ts',
  'tests/e2e/elemental-ui.spec.ts',
  'tests/e2e/storybook-geometry.spec.ts',
  'tests/e2e/storybook-contracts.spec.ts',
  'tests/e2e/storybook-spacing.spec.ts',
  'tests/e2e/storybook-adversarial.spec.ts',
  'tests/e2e/minigame-sandbox.spec.ts',
];

export default defineConfig({
  ...base,
  use: { ...BASE_USE, baseURL: STORYBOOK_URL },
  // The "every Elemental story" audit axe-scans ~40 stories in one test: ~1.5 min alone,
  // ~3 min when both browser projects contend for CPU (4 local workers). 120s was too tight.
  timeout: 300_000,
  expect: { timeout: 10_000 },
  globalTimeout: 20 * 60_000,
  projects: [
    {
      name: 'chromium-storybook-audit',
      use: { ...BASE_USE, baseURL: STORYBOOK_URL },
      testMatch: AUDIT_MATCH,
    },
    {
      name: 'webkit-storybook-audit',
      use: { ...BASE_USE, baseURL: STORYBOOK_URL },
      testMatch: AUDIT_MATCH,
    },
  ],
  webServer: {
    command: `npm run storybook -- --ci -p ${process.env.STORYBOOK_PORT ?? '6006'}`,
    url: STORYBOOK_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
