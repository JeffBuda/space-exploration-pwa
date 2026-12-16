/**
 * WI-12b: the route peek sheet states the route's cost and safety and engages the warp.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { pressDrawerTab } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';

async function openMap(page: Page, state = hubSeed) {
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await pressDrawerTab(page, 'Nav');
  await expect(page.getByTestId('star-map-canvas')).toBeVisible();
}

test.describe('Route peek sheet', () => {
  test('summarises the seeded route, then clears it', async ({ page }) => {
    await openMap(page);
    const peek = page.getByRole('button', { name: /^Route to / });
    await expect(peek).toBeVisible();
    await peek.click();
    const sheet = page.getByRole('dialog', { name: /^Route to / });
    await expect(sheet.getByText('✓ Safe lanes')).toBeVisible();
    await expect(sheet.getByText(/Arrive with \d+ EN/)).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Begin Transit' })).toBeEnabled();
    await sheet.getByRole('button', { name: 'Clear' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Route to / })).toHaveCount(0);
  });
});
