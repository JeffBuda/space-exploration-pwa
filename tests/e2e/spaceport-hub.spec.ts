/**
 * WI-06: the Spaceport is a hub. At 390×844 the six tiles and the Undock CTA are visible
 * without scrolling, every tile is a 44px+ target, and the probe bay is one tap away.
 * The Cargo Snag tile is exercised with a real hit-tested tap (BT-5) and the hub must
 * keep the document itself overflow-free at a short phone height (BT-2/BT-10).
 */
import { test, expect } from '@playwright/test';
import { acknowledgeHeldResult } from './helpers/acknowledgeResult';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';
import { expectCleanLayout } from './helpers/layoutAudit';

const welcome = PHASE_SCENARIOS.find((s) => s.name === 'SPACEPORT_WELCOME');

test('hub tiles and the Undock CTA fit the first fold and are 44px+ targets', async ({ page }) => {
  if (!welcome) throw new Error('missing SPACEPORT_WELCOME scenario');
  await page.setViewportSize({ width: 390, height: 844 });
  await seedGameRun(page, {
    state: { ...welcome.state, hackBots: [] },
    lastTimestampMs: Date.now(),
  });
  const tiles = page.getByTestId('spaceport-hub-tiles').getByRole('button');
  await expect(tiles).toHaveCount(6);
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

test('the Cargo Snag tile launches the game with a real tap and settling returns to the port', async ({
  page,
}) => {
  if (!welcome) throw new Error('missing SPACEPORT_WELCOME scenario');
  await seedGameRun(page, { state: welcome.state, lastTimestampMs: Date.now() });
  const tile = page.getByRole('button', { name: /Play Cargo Snag/ });
  // BT-3: the tile's label is opted into the critical-content geometry audit.
  await expect(tile).toHaveAttribute('data-ux-critical', 'true');
  await tile.click();
  await page.getByRole('button', { name: 'Snag cargo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Hidden bay 01', exact: true })).toBeVisible();
  // No flip in play; let the window close, then OK the held result.
  await acknowledgeHeldResult(page, 60_000);
  await expect(page.getByRole('heading', { name: /Spaceport$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Play Cargo Snag/ })).toBeVisible();
});

test('the hub keeps the document overflow-free at a short phone height', async ({ page }) => {
  if (!welcome) throw new Error('missing SPACEPORT_WELCOME scenario');
  await page.setViewportSize({ width: 390, height: 667 });
  await seedGameRun(page, { state: welcome.state, lastTimestampMs: Date.now() });
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }));
  expect(
    overflow.scrollWidth,
    `document horizontal overflow at 390x667: scrollWidth ${overflow.scrollWidth} > clientWidth ${overflow.clientWidth}`
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
  expect(
    overflow.scrollHeight,
    `document vertical overflow at 390x667: scrollHeight ${overflow.scrollHeight} > clientHeight ${overflow.clientHeight}`
  ).toBeLessThanOrEqual(overflow.clientHeight + 1);
  await expectCleanLayout(page, 'SPACEPORT_WELCOME at 390x667');
});
