import { defineConfig, devices } from '@playwright/test';

/**
 * PyBotIDE's browser journeys (docs/pybot/TESTING.md, Browser UAT for the IDE). The IDE is its own static site, so
 * these run against its production build under its real base path. Only the port is a knob (PYBOT_IDE_PORT), so a
 * stale server on the default port cannot answer for this run.
 */
const PORT = process.env.PYBOT_IDE_PORT ?? '4174';
const BASE_URL = `http://localhost:${PORT}/space-exploration-pwa/pybot-ide/`;

export default defineConfig({
  testDir: 'tests/pybot/ide',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `npm run pybot-ide:build && vite preview --config vite.pybot-ide.config.ts --port ${PORT} --strictPort --host localhost`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
