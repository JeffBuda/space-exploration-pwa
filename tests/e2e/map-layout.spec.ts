/**
 * WI-12a: the Star Map owns >= 55% of the phone viewport, its controls sit in a toolbar above
 * the stars instead of over them, and every map label renders at 12px or more.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { showStarMap } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';
import { recenterShip, zoomOutToSector } from './helpers/mapView';

const MIN_LABEL_PX = 12;
const MIN_TOUCH_PX = 44;
const MIN_MAP_SHARE = 0.55;

async function openMap(page: Page) {
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await showStarMap(page);
}

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} has no bounding box`);
  return box;
}

test.describe('Star Map layout (iOS portrait 390x844)', () => {
  test('the map takes at least 55% of the viewport height', async ({ page }) => {
    await openMap(page);
    const map = await boxOf(page, 'star-map-canvas');
    const height = await page.evaluate(() => window.innerHeight);
    expect(map.height / height).toBeGreaterThanOrEqual(MIN_MAP_SHARE - 0.005);
  });

  test('controls sit above the stars, are 44px targets and stay on screen', async ({ page }) => {
    await openMap(page);
    const viewport = await boxOf(page, 'star-map-viewport');
    const canvas = page.getByTestId('star-map-canvas');
    const controls = [
      ...['Edit', 'View', 'Zoom out', 'Zoom in'].map(
        (name) => [name, canvas.getByRole('button', { name, exact: true })] as const
      ),
      ['Ship focus', canvas.getByTestId('ship-focus-button')] as const,
    ];
    for (const [name, control] of controls) {
      const box = await control.boundingBox();
      if (!box) throw new Error(`${name} has no bounding box`);
      expect(box.y + box.height, `${name} clears the stars`).toBeLessThanOrEqual(viewport.y + 0.5);
      expect(box.width, `${name} width`).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
      expect(box.height, `${name} height`).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
      expect(box.x + box.width, `${name} fits the screen`).toBeLessThanOrEqual(390);
    }
  });

  test('zooming to the system orbit leaves the ship button at rest, though the dock row resizes the map', async ({
    page,
  }) => {
    await openMap(page);
    const button = page.getByTestId('star-map-canvas').getByTestId('ship-focus-button');
    await zoomOutToSector(page);
    await recenterShip(page);
    await expect(button).toHaveAttribute('data-step', 'orbit');
    await button.click();
    await expect(button).toHaveAttribute('data-step', 'locked');
    await expect(button).toBeDisabled();
  });

  test('Edit, View, zoom and the ship button share one row', async ({ page }) => {
    await openMap(page);
    const canvas = page.getByTestId('star-map-canvas');
    const names = ['Edit', 'View', 'Zoom out', 'Zoom in', 'Ship focus'];
    const centres: number[] = [];
    for (const name of names) {
      const control =
        name === 'Ship focus'
          ? canvas.getByTestId('ship-focus-button')
          : canvas.getByRole('button', { name, exact: true });
      const box = await control.boundingBox();
      if (!box) throw new Error(`${name} has no bounding box`);
      centres.push(box.y + box.height / 2);
    }
    for (const [index, centre] of centres.entries()) {
      expect(Math.abs(centre - centres[0]), `${names[index]} sits on the row`).toBeLessThan(1);
    }
  });

  test('every star name, tag and lane label renders at 12px or more', async ({ page }) => {
    await openMap(page);
    const sizes = await page.getByTestId('star-map-scene').evaluate((scene) =>
      Array.from(scene.querySelectorAll('.star-map-label text')).map((text) => {
        const glyph = text.closest('.map-glyph')?.getAttribute('transform') ?? '';
        const scale = Number(/scale\(([-\d.e]+)\)/.exec(glyph)?.[1] ?? 1);
        return Number(text.getAttribute('font-size')) * scale;
      })
    );
    expect(sizes.length).toBeGreaterThan(2);
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(MIN_LABEL_PX);
  });

  test('Edit and Inspect switch the map mode without touching the route', async ({ page }) => {
    await openMap(page);
    const canvas = page.getByTestId('star-map-canvas');
    const edit = canvas.getByRole('button', { name: 'Edit', exact: true });
    const inspect = canvas.getByRole('button', { name: 'View', exact: true });
    await expect(edit).toHaveAttribute('aria-pressed', 'true');
    await inspect.click();
    await expect(inspect).toHaveAttribute('aria-pressed', 'true');
    await canvas.getByRole('button', { name: /^Sol/ }).click();
    await expect(page.getByText(/View — Route Locked/)).toBeVisible();
    await edit.click();
    await expect(edit).toHaveAttribute('aria-pressed', 'true');
  });
});
