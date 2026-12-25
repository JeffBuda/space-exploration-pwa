/**
 * The Star Map beside a phase sheet and over the known galaxy. On the desktop deck a dismissible
 * sheet docks at the right and the map stays live next to it; on a phone it still covers the map.
 * The backdrop (specks, sector rings) draws only the revealed galaxy. Geometry and ARIA only.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { settleLayout } from './helpers/settle';
import { PHASE_SCENARIOS, hubSeed } from './helpers/phaseScenarios';
import { zoomOutToSector } from './helpers/mapView';

const orbiting = PHASE_SCENARIOS.find((s) => s.name === 'ORBITING_BODY')?.state;
const mining = PHASE_SCENARIOS.find((s) => s.name === 'LANDED_MINING')?.state;

async function box(loc: Locator) {
  const b = await loc.boundingBox();
  if (!b) throw new Error('element has no bounding box');
  return b;
}

async function openMap(page: Page, state: unknown) {
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('star-map-canvas')).toBeAttached();
  await settleLayout(page);
}

test.describe('desktop: the map stays live beside a docked sheet', () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
  });

  test('an open orbit sheet does not dim or block the map, and zoom stays clear of it', async ({
    page,
  }) => {
    await openMap(page, orbiting);
    const sheet = page.getByTestId('phase-sheet');
    await expect(sheet).toBeVisible();
    await expect(page.getByTestId('phase-sheet-scrim')).toBeHidden();
    await expect(
      page.getByTestId('star-map-canvas').locator('xpath=ancestor-or-self::*[@inert]')
    ).toHaveCount(0);

    const zoomIn = page.getByRole('button', { name: 'Zoom in' });
    const sheetBox = await box(sheet);
    const zoomBox = await box(zoomIn);
    expect(zoomBox.x + zoomBox.width).toBeLessThanOrEqual(sheetBox.x + 0.5);

    const tier = page.getByTestId('star-map-canvas');
    const before = await tier.getAttribute('data-zoom-tier');
    for (let i = 0; i < 12; i++) await zoomIn.click();
    await expect(tier).not.toHaveAttribute('data-zoom-tier', before ?? '');
    await expect(sheet).toBeVisible();
  });

  test('a locked mining sheet leaves the map live: no scrim, no mode switch, zoom works', async ({
    page,
  }) => {
    await openMap(page, mining);
    await expect(page.getByTestId('phase-sheet')).toHaveAttribute('data-locked', 'true');
    await expect(page.getByTestId('phase-sheet-scrim')).toBeHidden();
    await expect(
      page.getByTestId('star-map-canvas').locator('xpath=ancestor-or-self::*[@inert]')
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'View', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show whole chart' })).toBeEnabled();
    const zoomIn = page.getByRole('button', { name: 'Zoom in' });
    const tier = page.getByTestId('star-map-canvas');
    const before = await tier.getAttribute('data-zoom-tier');
    for (let i = 0; i < 12; i++) await zoomIn.click();
    await expect(tier).not.toHaveAttribute('data-zoom-tier', before ?? '');
  });
});

test.describe('phone: the sheet still covers the map', () => {
  test('the scrim is shown and the map is inert under an open sheet', async ({ page }) => {
    await openMap(page, orbiting);
    await expect(page.getByTestId('phase-sheet-scrim')).toBeVisible();
    await expect(
      page.getByTestId('star-map-canvas').locator('xpath=ancestor-or-self::*[@inert]')
    ).not.toHaveCount(0);
  });
});

test.describe('the backdrop draws only the known galaxy', () => {
  test('the outermost ring holds every revealed system', async ({ page }) => {
    await openMap(page, hubSeed);
    await zoomOutToSector(page);
    await settleLayout(page);
    const backdrop = page.getByTestId('sector-backdrop');
    await expect(backdrop).toBeAttached();
    const wheel = page.getByTestId('compass-wheel');
    const ringCount = await wheel.locator('circle').count();
    expect(ringCount).toBeGreaterThan(0);
    expect(ringCount).toBeLessThanOrEqual(24);
    await expect(page.getByTestId('sky-haze')).toHaveCount(0);

    const sol = await box(
      page.getByTestId('star-map-canvas').getByRole('button', { name: /^Sol/ })
    );
    const centreX = sol.x + sol.width / 2;
    const centreY = sol.y + sol.height / 2;
    const outer = wheel.locator('circle').last();
    const radius = Number(await outer.getAttribute('r'));
    const stars = page.getByTestId('star-map-scene').getByRole('button');
    const count = await stars.count();
    for (let i = 0; i < count; i++) {
      const b = await box(stars.nth(i));
      const d = Math.hypot(b.x + b.width / 2 - centreX, b.y + b.height / 2 - centreY);
      expect(d).toBeLessThanOrEqual(radius + 1);
    }
  });
});
