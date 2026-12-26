/**
 * WI-12a: the Star Map owns >= 55% of the phone viewport, its controls sit in a one-touch-target
 * wide rail beside the stars instead of over them, and every map label renders at 12px or more.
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

  test('the rail is one 44px column at the right of the stars and stays on screen', async ({
    page,
  }) => {
    await openMap(page);
    const viewport = await boxOf(page, 'star-map-viewport');
    const rail = await boxOf(page, 'map-side-rail');
    expect(rail.width).toBeCloseTo(MIN_TOUCH_PX, 0);
    expect(rail.x, 'the rail clears the stars').toBeGreaterThanOrEqual(
      viewport.x + viewport.width - 0.5
    );
    expect(rail.x + rail.width, 'the rail fits the screen').toBeLessThanOrEqual(390.5);
    expect(rail.height, 'the rail is as tall as the map').toBeCloseTo(viewport.height, 0);
  });

  test('every control is a 44px target inside the rail, and zoom has no buttons', async ({
    page,
  }) => {
    await openMap(page);
    const rail = await boxOf(page, 'map-side-rail');
    const canvas = page.getByTestId('star-map-canvas');
    const controls = [
      ...['Edit', 'View'].map(
        (name) => [name, canvas.getByRole('button', { name, exact: true })] as const
      ),
      ['Ship focus', canvas.getByTestId('ship-focus-button')] as const,
      ['Map zoom', canvas.getByRole('slider', { name: 'Map zoom' })] as const,
    ];
    for (const [name, control] of controls) {
      const box = await control.boundingBox();
      if (!box) throw new Error(`${name} has no bounding box`);
      expect(box.width, `${name} width`).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
      expect(box.height, `${name} height`).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
      expect(box.x, `${name} sits in the rail`).toBeGreaterThanOrEqual(rail.x - 0.5);
      expect(box.x + box.width, `${name} sits in the rail`).toBeLessThanOrEqual(
        rail.x + rail.width + 0.5
      );
    }
    await expect(canvas.getByRole('button', { name: /^Zoom (in|out)$/ })).toHaveCount(0);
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

  test('Edit, View, the ship button and the zoom slider stack in one column, slider last and tallest', async ({
    page,
  }) => {
    await openMap(page);
    const canvas = page.getByTestId('star-map-canvas');
    const rail = await boxOf(page, 'map-side-rail');
    const names = ['Edit', 'View', 'Ship focus', 'Map zoom'];
    const controls = [
      canvas.getByRole('button', { name: 'Edit', exact: true }),
      canvas.getByRole('button', { name: 'View', exact: true }),
      canvas.getByTestId('ship-focus-button'),
      canvas.getByRole('slider', { name: 'Map zoom' }),
    ];
    const boxes = [];
    for (const [index, control] of controls.entries()) {
      const box = await control.boundingBox();
      if (!box) throw new Error(`${names[index]} has no bounding box`);
      boxes.push(box);
    }
    for (const [index, box] of boxes.entries()) {
      expect(Math.abs(box.x - boxes[0].x), `${names[index]} shares the column`).toBeLessThan(1);
      if (index > 0) {
        expect(box.y, `${names[index]} sits under ${names[index - 1]}`).toBeGreaterThanOrEqual(
          boxes[index - 1].y + boxes[index - 1].height - 0.5
        );
      }
    }
    const slider = boxes[3];
    expect(slider.y + slider.height, 'the slider runs to the foot of the rail').toBeCloseTo(
      rail.y + rail.height - 4,
      0
    );
    expect(slider.height, 'the slider takes the space left').toBeGreaterThan(boxes[0].height * 3);
  });

  test('dragging the zoom slider zooms the map, and its thumb says how far', async ({ page }) => {
    await openMap(page);
    const canvas = page.getByTestId('star-map-canvas');
    const slider = canvas.getByRole('slider', { name: 'Map zoom' });
    const box = await slider.boundingBox();
    if (!box) throw new Error('the zoom slider has no bounding box');
    const x = box.x + box.width / 2;
    await page.mouse.move(x, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, box.y + 2, { steps: 6 });
    await expect(slider).toHaveAttribute('aria-valuetext', '10.0x');
    // The hub's dock row leaves with the deep tier and the rail grows: drag well past the foot.
    const foot = (await slider.boundingBox())?.y ?? box.y;
    await page.mouse.move(x, foot + box.height + 80, { steps: 6 });
    await page.mouse.up();
    await expect(slider).toHaveAttribute('aria-valuenow', '0');
    await expect(canvas).toHaveAttribute('data-zoom-tier', 'sector');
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
