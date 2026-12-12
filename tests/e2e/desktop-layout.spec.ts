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
    expect(t.height).toBeGreaterThanOrEqual(28);
    expect(t.height).toBeLessThanOrEqual(34);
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
      expect(b.height).toBeLessThanOrEqual(34);
      expect(b.width).toBeLessThan(dock.width - 20);
    }
  });

  test('HUD is a single compact strip and route actions are content-sized buttons', async ({
    page,
  }) => {
    await openDeck(page);
    const hud = await box(page.getByTestId('top-hud-bar'));
    expect(hud.height).toBeLessThanOrEqual(44);
    const map = await box(page.getByTestId('deck-map-pane'));
    for (const name of ['Set course', 'Clear', 'Begin Transit']) {
      const b = await box(page.getByRole('button', { name }));
      expect(b.height, name).toBeGreaterThanOrEqual(28);
      expect(b.height, name).toBeLessThanOrEqual(34);
      expect(b.width, name).toBeLessThan(map.width / 4);
    }
  });

  test('the map fills the pane above a compact route strip (no empty slab)', async ({ page }) => {
    await openDeck(page);
    const canvas = await box(page.getByTestId('star-map-canvas'));
    const pane = await box(page.getByTestId('deck-map-pane'));
    expect(canvas.height).toBeGreaterThan(pane.height * 0.55);
  });

  test('console tab strip is compact and the gripper resizes it within clamps, persisted', async ({
    page,
  }) => {
    await openDeck(page);
    const tablist = await box(page.getByRole('tablist'));
    expect(tablist.height).toBeLessThanOrEqual(36);
    const gripper = page.getByTestId('drawer-gripper');
    await expect(gripper).toHaveCSS('cursor', 'row-resize');
    const before = await box(page.getByTestId('docked-console'));
    const g = await box(gripper);
    const x = g.x + g.width / 2;
    const startY = g.y + g.height / 2;
    await page.mouse.move(x, startY);
    await page.mouse.down();
    await page.mouse.move(x, startY - 120, { steps: 6 });
    await expect(gripper).toHaveAttribute('data-dragging', 'true');
    expect(await page.evaluate(() => document.body.style.userSelect)).toBe('none');
    await page.mouse.up();
    expect(await page.evaluate(() => document.body.style.userSelect)).toBe('');
    const taller = await box(page.getByTestId('docked-console'));
    expect(Math.abs(taller.height - (before.height + 120))).toBeLessThanOrEqual(2);
    const moved = await box(gripper);
    await page.mouse.move(x, moved.y + moved.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, 895, { steps: 6 });
    await page.mouse.up();
    const shortest = await box(page.getByTestId('docked-console'));
    expect(shortest.height).toBeGreaterThanOrEqual(120);
    expect(shortest.height).toBeLessThan(taller.height);
    await expect(gripper).toHaveAttribute('aria-valuenow', '120');
    await page.reload();
    await expect(page.getByTestId('desktop-deck')).toBeVisible();
    await expect(page.getByTestId('drawer-gripper')).toHaveAttribute('aria-valuenow', '120');
  });

  test('zooming out below 0.7x fades non-essential map labels but keeps nodes tappable', async ({
    page,
  }) => {
    test.slow(); // up to a dozen sequential zoom clicks: generous under parallel CI load
    await openDeck(page);
    const canvas = page.getByTestId('star-map-canvas');
    const zoomOut = canvas.getByRole('button', { name: 'Zoom out' });
    for (let i = 0; i < 12 && (await canvas.getAttribute('data-low-zoom')) !== 'true'; i++) {
      await zoomOut.click();
    }
    await expect(canvas).toHaveAttribute('data-low-zoom', 'true');
    const faded = canvas.locator('.star-map-label[data-essential="false"]').first();
    await expect(faded).toHaveCSS('opacity', '0');
    await expect(canvas.locator('.star-map-label[data-essential="true"]').first()).toHaveCSS(
      'opacity',
      '1'
    );
    expect(await canvas.getByRole('button').count()).toBeGreaterThan(1);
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
    await page.getByRole('tab', { name: 'StarBot' }).click();
    await expect(page.getByRole('tab', { name: 'StarBot' })).toHaveAttribute(
      'data-state',
      'active'
    );
    await expect(page.getByTestId('bottom-drawer')).toHaveCount(0);
  });
});
