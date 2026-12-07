/**
 * US-025 desktop 4X command deck (>=1280px). Geometry + ARIA only, no pixel snapshots:
 * map and active screen render together, no pane overlaps another, and the
 * Full-Screen Map toggle expands/restores the map.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed } from './helpers/phaseScenarios';

test.use({
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
});

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function box(loc: Locator): Promise<Box> {
  const b = await loc.boundingBox();
  if (!b) throw new Error('element has no bounding box');
  return b;
}

function overlaps(a: Box, b: Box): boolean {
  const ex = 0.5;
  return (
    a.x < b.x + b.width - ex &&
    b.x < a.x + a.width - ex &&
    a.y < b.y + b.height - ex &&
    b.y < a.y + a.height - ex
  );
}

async function openDeck(page: Page) {
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('desktop-deck')).toBeVisible();
}

test.describe('desktop command deck (1440x900)', () => {
  test('map and active screen render together with no overlapping panes', async ({ page }) => {
    await openDeck(page);
    const map = await box(page.getByTestId('star-map-canvas'));
    const main = await box(page.getByTestId('screen-main'));
    const dock = await box(page.getByTestId('screen-action-dock'));
    const consolePane = await box(page.getByTestId('docked-console'));
    expect(map.width).toBeGreaterThan(500);
    expect(main.width).toBeGreaterThan(500);
    const panes = { map, main, dock, consolePane };
    const names = Object.keys(panes) as (keyof typeof panes)[];
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        expect(overlaps(panes[names[i]], panes[names[j]]), `${names[i]} vs ${names[j]}`).toBe(
          false
        );
      }
    }
    await expect(page.getByTestId('bottom-drawer')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Nav' })).toHaveCount(0);
  });

  test('map takes ~60% and the command column ~40% of the width', async ({ page }) => {
    await openDeck(page);
    const mapPane = await box(page.getByTestId('deck-map-pane'));
    const command = await box(page.getByTestId('deck-command-pane'));
    expect(Math.abs(mapPane.width / 1440 - 7 / 12)).toBeLessThan(0.02);
    expect(Math.abs(command.width / 1440 - 5 / 12)).toBeLessThan(0.02);
  });

  test('Full-Screen Map toggle expands the map and restores the split view', async ({ page }) => {
    await openDeck(page);
    const toggle = page.getByTestId('map-fullscreen-toggle');
    const t = await box(toggle);
    expect(t.height).toBeGreaterThanOrEqual(36);
    expect(t.height).toBeLessThanOrEqual(40);
    await toggle.click();
    await expect(page.getByTestId('deck-command-pane')).toHaveCount(0);
    const full = await box(page.getByTestId('deck-map-pane'));
    expect(full.width).toBeGreaterThanOrEqual(1440 - 2);
    await toggle.click();
    await expect(page.getByTestId('deck-command-pane')).toBeVisible();
    const split = await box(page.getByTestId('deck-map-pane'));
    expect(split.width).toBeLessThan(1000);
  });

  test('dragging the divider resizes the panes within clamps and persists the split', async ({
    page,
  }) => {
    await openDeck(page);
    const divider = page.getByTestId('split-divider');
    const d = await box(divider);
    const y = d.y + d.height / 2;
    await page.mouse.move(d.x + d.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(900, y, { steps: 6 });
    await page.mouse.up();
    const widened = await box(page.getByTestId('deck-map-pane'));
    expect(Math.abs(widened.width / 1440 - 900 / 1440)).toBeLessThan(0.02);
    const moved = await box(divider);
    await page.mouse.move(moved.x + moved.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(5, y, { steps: 6 });
    await page.mouse.up();
    const clamped = await box(page.getByTestId('deck-map-pane'));
    expect(clamped.width / 1440).toBeGreaterThanOrEqual(0.34);
    await expect(divider).toHaveAttribute('aria-valuenow', '35');
    await page.reload();
    await expect(page.getByTestId('desktop-deck')).toBeVisible();
    await expect(page.getByTestId('split-divider')).toHaveAttribute('aria-valuenow', '35');
  });

  test('controls are compact and dock buttons are content-sized, not full-width slabs', async ({
    page,
  }) => {
    await openDeck(page);
    const dock = await box(page.getByTestId('screen-action-dock'));
    const buttons = page.getByTestId('screen-action-dock').getByRole('button');
    const count = await buttons.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const b = await box(buttons.nth(i));
      expect(b.height).toBeLessThanOrEqual(40);
      expect(b.width).toBeLessThan(dock.width - 20);
    }
  });

  test('dense density shrinks controls to 28px and reset restores the default split', async ({
    page,
  }) => {
    await openDeck(page);
    await page.getByTestId('desktop-settings-toggle').click();
    await page.getByRole('radio', { name: 'Dense' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    const toggle = await box(page.getByTestId('map-fullscreen-toggle'));
    expect(toggle.height).toBeLessThanOrEqual(30);
    await page.getByTestId('split-divider').focus();
    await page.keyboard.press('End');
    await page.getByTestId('split-divider').dblclick();
    await expect(page.getByTestId('split-divider')).toHaveAttribute('aria-valuenow', '58');
  });

  test('console tabs switch without opening a drawer', async ({ page }) => {
    await openDeck(page);
    await page.getByRole('tab', { name: 'Co-Pilot' }).click();
    await expect(page.getByRole('tab', { name: 'Co-Pilot' })).toHaveAttribute(
      'data-state',
      'active'
    );
    await expect(page.getByTestId('bottom-drawer')).toHaveCount(0);
  });
});
