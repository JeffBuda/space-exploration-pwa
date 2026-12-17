/**
 * WI-13: the Codex tab plans the next trip. "Where next?" lists the advisor's picks and Go plots
 * the route (never warps); the table is a minimap that zooms to 44px cells; a cell opens its
 * detail; the list view is the keyboard-friendly alternative.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { pressDrawerTab, pressSubTab } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';

const MIN_TOUCH_PX = 44;

async function openMissionsSubTab(page: Page, subTab: 'Next' | 'Elements') {
  await seedGameRun(page, { state: { ...hubSeed, activeRoute: [] }, lastTimestampMs: Date.now() });
  await pressDrawerTab(page, 'Missions');
  await pressSubTab(page, subTab);
}

async function openNextPicks(page: Page) {
  await openMissionsSubTab(page, 'Next');
  await expect(page.getByRole('region', { name: 'Where next?' })).toBeVisible();
}

async function openCodex(page: Page) {
  await openMissionsSubTab(page, 'Elements');
  await expect(page.getByRole('region', { name: 'Discovery Codex' })).toBeVisible();
}

test.describe('Codex advisor (iOS portrait 390x844)', () => {
  test('Where next? lists up to three picks, each with cost, risk and a Go button', async ({
    page,
  }) => {
    await openNextPicks(page);
    const card = page.getByRole('region', { name: 'Where next?' });
    const rows = card.getByRole('listitem');
    expect(await rows.count()).toBeGreaterThan(0);
    expect(await rows.count()).toBeLessThanOrEqual(3);
    await expect(rows.first()).toContainText(/\d+ EN/);
    await expect(rows.first().getByRole('button', { name: /^Go to / })).toBeVisible();
  });

  test('Go plots the route and opens the map without warping', async ({ page }) => {
    await openNextPicks(page);
    await page
      .getByRole('region', { name: 'Where next?' })
      .getByRole('button', { name: /^Go to / })
      .first()
      .click();
    await expect(page.getByTestId('star-map-canvas')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Route to / })).toBeVisible();
    await expect(page.getByText('Star System Hub')).toBeVisible();
  });

  test('the table zooms until cells are 44px and a cell opens its detail', async ({ page }) => {
    await openCodex(page);
    await expect(page.getByRole('button', { name: /Hydrogen/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Zoom in to explore' }).click();
    const cell = page.getByRole('button', { name: /^Hydrogen \(H\)/ });
    const box = await cell.boundingBox();
    if (!box) throw new Error('zoomed cell has no bounding box');
    expect(box.width).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
    expect(box.height).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
    await cell.click();
    const sheet = page.getByRole('dialog', { name: 'Hydrogen (H)' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(sheet).toHaveCount(0);
  });

  test('the list view shows every element and is keyboard operable', async ({ page }) => {
    await openCodex(page);
    await page.getByLabel('Codex view').getByRole('radio', { name: 'List' }).click();
    const list = page.getByRole('list', { name: 'Elements' });
    await expect(list.getByRole('listitem')).toHaveCount(118);
    const first = list.getByRole('button').first();
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});
