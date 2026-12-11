/**
 * WI-12b: map lenses and the route peek sheet. The Risk lens shows only earned intel plus the
 * published prior; the sheet states the route's cost and safety and engages the warp.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { pressDrawerTab } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';
import { UAT_UNIVERSE } from './helpers/universe';

const SOL_LANE = UAT_UNIVERSE.universeEdges.find(
  (e) => e.sourceId === 'sol' || e.targetId === 'sol'
);

async function openMap(page: Page, state = hubSeed) {
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await pressDrawerTab(page, 'Map');
  await expect(page.getByTestId('star-map-canvas')).toBeVisible();
}

test.describe('Map lenses (iOS portrait 390x844)', () => {
  test('lens pills are exclusive radios that are at least 44px tall', async ({ page }) => {
    await openMap(page);
    const lenses = page.getByLabel('Map lens').getByRole('radio');
    await expect(lenses).toHaveText(['Route', '★ Codex', '☠ Risk', 'Ports']);
    await expect(page.getByRole('radio', { name: 'Route' })).toBeChecked();
    await page.getByRole('radio', { name: '☠ Risk' }).click();
    await expect(page.getByRole('radio', { name: '☠ Risk' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Route' })).not.toBeChecked();
    for (const box of await lenses.evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect())
    )) {
      expect(box.height).toBeGreaterThanOrEqual(43.5);
    }
  });

  test('the Risk lens shows the prior on unknown lanes and ☠ only on earned intel', async ({
    page,
  }) => {
    if (!SOL_LANE) throw new Error('generated Sol has no lane');
    await openMap(page, { ...hubSeed, knownPirateEdgeIds: [SOL_LANE.id], knownClearEdgeIds: [] });
    const scene = page.getByTestId('star-map-scene');
    await expect(scene.getByText(/ LY$/).first()).toBeVisible();
    await expect(scene.getByText(/≈ 1 in/)).toHaveCount(0);
    await page.getByRole('radio', { name: '☠ Risk' }).click();
    await expect(scene.getByText(/≈ 1 in \d+ ☠/).first()).toBeVisible();
    await expect(scene.getByText(/^☠ [\d.]+ LY$/)).toHaveCount(1);
  });
});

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
