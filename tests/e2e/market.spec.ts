/**
 * WI-10 market redesign (iPhone 14, 390x844): a searchable list of 56 px rows, filter pills,
 * and a bottom trade sheet that never lets the player overspend.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { buildSeedState } from './helpers/universe';

function marketSeed(overrides: Parameters<typeof buildSeedState>[0] = {}) {
  return buildSeedState({
    gamePhase: 'SPACEPORT_MARKET',
    credits: 100,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: {},
    discoveredElementIds: [],
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    ...overrides,
  });
}

test.describe('Spaceport market', () => {
  test('rows are at least 56 px tall and search narrows the list', async ({ page }) => {
    await seedGameRun(page, { state: marketSeed(), lastTimestampMs: Date.now() });
    const first = page.getByTestId('trade-row-RCN');
    await expect(first).toBeVisible();
    expect((await first.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(56);

    await page.getByRole('searchbox', { name: 'Search market' }).fill('gold');
    await expect(page.getByTestId('trade-row-Au')).toBeVisible();
    await expect(page.getByTestId('trade-row-RCN')).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'Search market' }).fill('zzzz');
    await expect(page.getByText('Nothing matches.')).toBeVisible();
  });

  test('the ★ For Codex filter follows what is discovered', async ({ page }) => {
    await seedGameRun(page, {
      state: marketSeed({ discoveredElementIds: [1] }),
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByTestId('trade-row-H')).toBeVisible();
    await page.getByRole('radio', { name: '★ For Codex' }).click();
    await expect(page.getByTestId('trade-row-H')).toHaveCount(0);
    await expect(page.getByTestId('trade-row-He')).toContainText('★ New');
  });

  test('the trade sheet fits the viewport, blocks overspending and nothing-to-sell', async ({
    page,
  }) => {
    await seedGameRun(page, { state: marketSeed({ credits: 10 }), lastTimestampMs: Date.now() });
    await page.getByTestId('trade-row-Fe').click();
    const sheet = page.getByRole('dialog', { name: 'Trade Iron' });
    await expect(sheet).toBeVisible();
    const sheetBox = await sheet.boundingBox();
    expect((sheetBox?.y ?? 0) + (sheetBox?.height ?? 0)).toBeLessThanOrEqual(844);
    await expect(page.getByRole('button', { name: 'Buy Iron' })).toBeDisabled();
    await expect(page.getByText('Not enough credits for one unit.')).toBeVisible();
    await page.getByRole('radio', { name: 'Sell' }).click();
    await expect(page.getByText('Nothing in your hold to sell.')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet).toHaveCount(0);
  });
});
