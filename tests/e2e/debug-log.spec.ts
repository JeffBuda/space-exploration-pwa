/**
 * The Debug log (Comms > Log > Debug): Voice API and StarBot diagnostic lines plus
 * Console / Errors. Window/viewport resize and render events are not logged, and the
 * retired viewport experiment buttons are absent.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { openComms } from './helpers/drawer';
import { expectCleanLayout } from './helpers/layoutAudit';
import { hubSeed } from './helpers/phaseScenarios';

async function showDebugFilter(page: Page) {
  await page.getByLabel('Filter by type').selectOption('debug');
  return page.getByTestId('debug-log');
}

async function openDebugLog(page: Page) {
  await openComms(page, 'Log');
  return showDebugFilter(page);
}

test.describe('Debug log (390x844)', () => {
  test.beforeEach(async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  });

  test('omits viewport experiments, Mark now, persistent probes, and window/resize logging', async ({
    page,
  }) => {
    const debug = await openDebugLog(page);
    await expect(debug).toBeVisible();
    await expect(page.getByTestId('viewport-experiments')).toHaveCount(0);
    await expect(debug.getByRole('button', { name: 'Mark now' })).toHaveCount(0);
    await expect(page.locator('[data-viewport-probe]')).toHaveCount(0);
    await expect(page.getByLabel('Filter debug logs by category').locator('option')).toHaveText([
      'All logs',
      'Voice API',
      'StarBot',
      'UI',
    ]);

    await debug.getByRole('button', { name: 'Clear' }).click();
    await expect(debug.getByText('No debug lines yet')).toBeVisible();

    await page.setViewportSize({ width: 390, height: 700 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await expect(debug.getByTestId('debug-log-entry')).toHaveCount(0);
    await expect(debug.getByText('No debug lines yet')).toBeVisible();
    await expectCleanLayout(page, 'Debug log');
  });

  test('records StarBot commands under the StarBot filter and Clear empties the list', async ({
    page,
  }) => {
    await openComms(page, 'StarBot');
    const input = page.getByRole('textbox', { name: 'Message to StarBot' });
    const typeInstead = page.getByRole('button', { name: 'Type instead' });
    await expect
      .poll(async () => (await typeInstead.isVisible()) || (await input.isVisible()))
      .toBe(true);
    if (await typeInstead.isVisible()) await typeInstead.click();
    await input.fill('status');
    await input.press('Enter');

    await page.getByRole('radio', { name: 'Log', exact: true }).click();
    const debug = await showDebugFilter(page);
    await page.getByLabel('Filter debug logs by category').selectOption('starbot');
    await expect(debug.getByTestId('debug-log-entry')).toHaveCount(1);
    await expect(debug.getByTestId('debug-log-entry').first()).toContainText('"status"');

    await debug.getByRole('button', { name: 'Clear' }).click();
    await expect(debug.getByTestId('debug-log-entry')).toHaveCount(0);
    await expect(debug.getByText('No debug lines yet')).toBeVisible();
  });
});
