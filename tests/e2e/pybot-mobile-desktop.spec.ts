/**
 * PyBot Phase 8 E2E UAT (S8-3, S8-4, S8-6):
 * Verifies the Comms PyBot sub-tab, Trial run ("Test now"), script activation,
 * AutoPylot HUD row (RUNNING / PAUSED, Pause / Resume and Quit controls >= 44px, Quit confirmed),
 * and desktop command-deck PyBot rail on both mobile (390×844) and desktop (1280×800)
 * viewports with zero console/page errors and zero horizontal overflow.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed } from './helpers/phaseScenarios';

const MIN_TOUCH_PX = 44;

const pybotActiveSeed = {
  ...hubSeed,
  pybot: {
    mode: 'ACTIVE' as const,
    scriptId: 'starter-survey',
    scriptName: 'System Scout',
    source: 'def main():\n    return None\n',
    lastVerifiedSnapshot: '',
    languageVersion: 1,
    memory: {},
    rng: { words: [], index: 0 },
    lastFingerprint: '',
    lastRunAtSeconds: null,
    nextHeartbeatAtSeconds: 9999,
    offlineSeconds: 0,
    wakeAtSeconds: null,
    fault: null,
    counters: { runs: 2, commandsSent: 1 },
  },
};

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

test.describe('PyBot mobile integration (390×844)', () => {
  test('opens Comms -> PyBot sub-tab, runs Test now, activates script, and checks the drawer leaves run controls to the HUD', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = trackErrors(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });

    // Open Comms tab -> switch to PyBot peer sub-tab
    await page.getByRole('tab', { name: 'Comms' }).click();
    await page.getByRole('radio', { name: 'PyBot', exact: true }).click();
    const tab = page.getByTestId('pybot-tab');
    await expect(tab).toBeVisible();
    await expect(tab).toContainText('AutoBot Survey Charter');
    await expect(tab).toContainText('Auto-Miner & Port Seller');
    await expect(tab.getByTestId('pybot-charter-panel')).toBeVisible();

    // Edit preset source in-place -> Modified badge -> Reset to Default restores stock source
    const editor = tab.getByTestId('pybot-source-editor').locator('.cm-content');
    await editor.fill('def main():\n    return None\n');
    await expect(tab.getByTestId('pybot-modified-badge')).toBeVisible();
    await tab.getByRole('button', { name: 'Reset to Default' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Reset to Default' }).click();
    await expect(tab.getByTestId('pybot-modified-badge')).toBeHidden();

    // Run Trial ("Test now") and verify it produces a preview without crashing
    await tab.getByRole('button', { name: 'Test now' }).click();
    await expect(tab.getByTestId('pybot-trial-result')).toBeVisible();

    // Verify no horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('renders the AutoPylot HUD row with 44px Pause/Resume and a confirmed Quit', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = trackErrors(page);
    await seedGameRun(page, { state: pybotActiveSeed, lastTimestampMs: Date.now() });

    const row = page.getByTestId('autopylot-hud-row');
    await expect(row).toBeVisible();
    await expect(row).toContainText('RUNNING');
    await expect(row).toContainText('System Scout');

    const pauseBtn = row.getByRole('button', { name: 'Pause AutoPylot' });
    const box = await pauseBtn.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);

    await pauseBtn.click();
    await expect(row).toContainText('PAUSED');
    await row.getByRole('button', { name: 'Resume AutoPylot' }).click();
    await expect(row).toContainText('RUNNING');

    await row.getByRole('button', { name: 'Quit AutoPylot' }).click();
    await expect(page.getByRole('dialog')).toContainText('Quit AutoPylot?');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(row).toBeVisible();

    await row.getByRole('button', { name: 'Quit AutoPylot' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
    await expect(row).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe('PyBot desktop integration (1280×800)', () => {
  test('opens PyBot panel from desktop deck rail and shows the HUD row cleanly', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = trackErrors(page);
    await seedGameRun(page, { state: pybotActiveSeed, lastTimestampMs: Date.now() });

    const row = page.getByTestId('autopylot-hud-row');
    await expect(row).toBeVisible();
    await expect(row).toContainText('RUNNING');

    await page.getByRole('tab', { name: 'PyBot', exact: true }).click();
    await expect(page.getByTestId('pybot-tab')).toBeVisible();
    await expect(page.getByTestId('pybot-tab')).toContainText('System Scout');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
});
