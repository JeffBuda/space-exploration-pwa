/**
 * WI-06: the Spaceport is a hub. At 390×844 the four tiles and the Undock CTA are visible
 * without scrolling, every tile is a 44px+ target, and the probe bay is one tap away.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const welcome = PHASE_SCENARIOS.find((s) => s.name === 'SPACEPORT_WELCOME');

test('hub tiles and the Undock CTA fit the first fold and are 44px+ targets', async ({ page }) => {
  if (!welcome) throw new Error('missing SPACEPORT_WELCOME scenario');
  await page.setViewportSize({ width: 390, height: 844 });
  await seedGameRun(page, { state: welcome.state, lastTimestampMs: Date.now() });
  const tiles = page.getByTestId('spaceport-hub-tiles').getByRole('button');
  await expect(tiles).toHaveCount(4);
  const dock = await page.getByTestId('screen-action-dock').boundingBox();
  for (const tile of await tiles.all()) {
    const box = await tile.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(dock?.y ?? 0);
  }
  await expect(page.getByRole('button', { name: /Undock to System Orbit/ })).toBeVisible();
});

test('the probe bay opens from its tile', async ({ page }) => {
  if (!welcome) throw new Error('missing SPACEPORT_WELCOME scenario');
  await seedGameRun(page, { state: welcome.state, lastTimestampMs: Date.now() });
  await expect(page.getByRole('region', { name: 'Launch Probe' })).toHaveCount(0);
  await page.getByRole('button', { name: /Probe Bay/ }).click();
  await expect(page.getByRole('region', { name: 'Launch Probe' })).toBeVisible();
});
