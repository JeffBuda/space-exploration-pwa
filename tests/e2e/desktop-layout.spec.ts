/**
 * Desktop deck (>=1280px). Geometry + ARIA only, no pixel snapshots: the stage (active screen,
 * action dock, tab rail) sits beside an always-visible Log-over-StarBot side pane, no pane
 * overlaps another, rail tabs open a sheet over the stage only, and the transit screen shows
 * the live star map.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { settleLayout } from './helpers/settle';
import { hubSeed, PHASE_SCENARIOS } from './helpers/phaseScenarios';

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
  // The HUD and Next strip mount a beat after the shell; measure only once they have.
  await expect(page.getByTestId('top-hud-bar')).toBeVisible();
  await settleLayout(page);
}

test.describe('desktop deck (1440x900)', () => {
  test('screen, dock, rail and side pane render together with no overlapping panes', async ({
    page,
  }) => {
    await openDeck(page);
    const panes = {
      main: await box(page.getByTestId('screen-main')),
      dock: await box(page.getByTestId('screen-action-dock')),
      rail: await box(page.getByTestId('stage-rail')),
      side: await box(page.getByTestId('deck-side-pane')),
    };
    expect(panes.main.width).toBeGreaterThan(800);
    const names = Object.keys(panes) as (keyof typeof panes)[];
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        expect(overlaps(panes[names[i]], panes[names[j]]), `${names[i]} vs ${names[j]}`).toBe(
          false
        );
      }
    }
    await expect(page.getByTestId('bottom-drawer')).toHaveCount(0);
  });

  test('the rail carries Cargo, Financials, Game and Goals; the map, Log and StarBot are not tabs', async ({
    page,
  }) => {
    await openDeck(page);
    for (const name of ['Cargo', 'Financials', 'Game', 'Goals']) {
      await expect(page.getByRole('tab', { name, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('tab', { name: 'Nav', exact: true })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'StarBot', exact: true })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Log', exact: true })).toHaveCount(0);
  });

  test('the stage takes ~76% of the width and the side pane the rest', async ({ page }) => {
    await openDeck(page);
    const stage = await box(page.getByTestId('deck-stage'));
    const side = await box(page.getByTestId('deck-side-pane'));
    expect(Math.abs(stage.width / 1440 - 0.76)).toBeLessThan(0.02);
    expect(side.width).toBeGreaterThanOrEqual(320);
  });

  test('Log sits above StarBot in the side pane, both visible', async ({ page }) => {
    await openDeck(page);
    const log = await box(page.getByTestId('side-log'));
    const bot = await box(page.getByTestId('side-starbot'));
    expect(log.y + log.height).toBeLessThanOrEqual(bot.y + 1);
    expect(log.height).toBeGreaterThan(100);
    expect(bot.height).toBeGreaterThan(200);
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
    const narrowed = await box(page.getByTestId('deck-stage'));
    expect(Math.abs(narrowed.width / 1440 - 900 / 1440)).toBeLessThan(0.02);
    const moved = await box(divider);
    await page.mouse.move(moved.x + moved.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(5, y, { steps: 6 });
    await page.mouse.up();
    const clamped = await box(page.getByTestId('deck-stage'));
    expect(clamped.width / 1440).toBeGreaterThanOrEqual(0.49);
    await expect(divider).toHaveAttribute('aria-valuenow', '50');
    await page.reload();
    await expect(page.getByTestId('desktop-deck')).toBeVisible();
    await expect(page.getByTestId('split-divider')).toHaveAttribute('aria-valuenow', '50');
  });

  test('the StarBot gripper resizes StarBot within clamps and persists', async ({ page }) => {
    await openDeck(page);
    const gripper = page.getByRole('separator', { name: 'Resize StarBot height' });
    await expect(gripper).toHaveCSS('cursor', 'row-resize');
    const before = await box(page.getByTestId('side-starbot'));
    const g = await box(gripper);
    const x = g.x + g.width / 2;
    const startY = g.y + g.height / 2;
    await page.mouse.move(x, startY);
    await page.mouse.down();
    await page.mouse.move(x, startY - 100, { steps: 6 });
    await expect(gripper).toHaveAttribute('data-dragging', 'true');
    await page.mouse.up();
    const taller = await box(page.getByTestId('side-starbot'));
    expect(Math.abs(taller.height - (before.height + 100))).toBeLessThanOrEqual(2);
    const moved = await box(gripper);
    await page.mouse.move(x, moved.y + moved.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, 895, { steps: 6 });
    await page.mouse.up();
    await expect(gripper).toHaveAttribute('aria-valuenow', '120');
    await page.reload();
    await expect(page.getByTestId('desktop-deck')).toBeVisible();
    await expect(page.getByRole('separator', { name: 'Resize StarBot height' })).toHaveAttribute(
      'aria-valuenow',
      '120'
    );
  });
});

test.describe('desktop deck rail and transit (1440x900)', () => {
  test('a rail tab opens a sheet over the stage only, and Escape closes it', async ({ page }) => {
    await openDeck(page);
    await page.getByRole('tab', { name: 'Cargo' }).click();
    const sheet = page.getByTestId('stage-rail-sheet');
    await expect(sheet).toBeVisible();
    const stage = await box(page.getByTestId('deck-stage'));
    const s = await box(sheet);
    const rail = await box(page.getByTestId('stage-rail'));
    expect(s.x).toBeGreaterThanOrEqual(stage.x - 1);
    expect(s.x + s.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
    expect(s.y + s.height).toBeLessThanOrEqual(rail.y + 1);
    expect(overlaps(s, await box(page.getByTestId('deck-side-pane')))).toBe(false);
    await expect(page.getByRole('region', { name: 'StarBot', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  });

  test('the stage shows the star map and zooming out fades minor labels', async ({ page }) => {
    test.slow(); // up to a dozen sequential zoom clicks: generous under parallel CI load
    await openDeck(page);
    const canvas = page.getByTestId('screen-main').getByTestId('star-map-canvas');
    await expect(canvas).toBeVisible();
    expect((await box(canvas)).height).toBeGreaterThan(350);
    const zoomOut = canvas.getByRole('button', { name: 'Zoom out' });
    for (let i = 0; i < 12 && (await canvas.getAttribute('data-low-zoom')) !== 'true'; i++) {
      await zoomOut.click();
    }
    await expect(canvas).toHaveAttribute('data-low-zoom', 'true');
    await expect(canvas.locator('.star-map-label[data-essential="false"]').first()).toHaveCSS(
      'opacity',
      '0'
    );
    expect(await canvas.getByRole('button').count()).toBeGreaterThan(1);
  });

  test('the sheet gripper resizes the sheet within clamps and persists', async ({ page }) => {
    await openDeck(page);
    await page.getByRole('tab', { name: 'Cargo' }).click();
    const gripper = page.getByRole('separator', { name: 'Resize panel height' });
    const before = await box(page.getByTestId('stage-rail-sheet'));
    const g = await box(gripper);
    const x = g.x + g.width / 2;
    const y = g.y + g.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 100, { steps: 6 });
    await page.mouse.up();
    const shorter = await box(page.getByTestId('stage-rail-sheet'));
    expect(Math.abs(shorter.height - (before.height - 100))).toBeLessThanOrEqual(2);
    await page.reload();
    await page.getByRole('tab', { name: 'Cargo' }).click();
    const reopened = await box(page.getByTestId('stage-rail-sheet'));
    expect(Math.abs(reopened.height - shorter.height)).toBeLessThanOrEqual(2);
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
    const hud = await box(page.getByTestId('top-hud-bar'));
    expect(hud.height).toBeLessThanOrEqual(44);
    expect((await box(page.getByRole('tablist'))).height).toBeLessThanOrEqual(40);
  });

  test('dense density shrinks controls to 28px and reset restores the default split', async ({
    page,
  }) => {
    await openDeck(page);
    await page.getByTestId('desktop-settings-toggle').click();
    await page.getByRole('radio', { name: 'Dense' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    const toggle = await box(page.getByTestId('desktop-settings-toggle'));
    expect(toggle.height).toBeLessThanOrEqual(30);
    await page.getByTestId('split-divider').focus();
    await page.keyboard.press('End');
    await page.getByTestId('split-divider').dblclick();
    await expect(page.getByTestId('split-divider')).toHaveAttribute('aria-valuenow', '76');
  });

  test('the transit screen is the live star map with the countdown under the ship', async ({
    page,
  }) => {
    const transit = PHASE_SCENARIOS.find((s) => s.name === 'IN_TRANSIT');
    if (!transit) throw new Error('missing IN_TRANSIT scenario');
    await seedGameRun(page, { state: transit.state, lastTimestampMs: Date.now() });
    const map = page.getByTestId('map-stage');
    await expect(map).toBeVisible();
    const m = await box(map);
    expect(m.height).toBeGreaterThan(200);
    await expect(map.getByTestId('star-map-canvas')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
    const info = page.getByTestId('transit-info');
    await expect(info.getByText(/Arrives in/)).toBeVisible();
    await expect(page.getByTestId('transit-ship-marker')).toContainText('%');
    const ship = await box(page.getByTestId('transit-ship-chevron'));
    const readout = await box(info);
    expect(readout.y).toBeGreaterThanOrEqual(ship.y + ship.height);
    expect(readout.y + readout.height).toBeLessThanOrEqual(m.y + m.height);
    const toolbar = page
      .getByRole('button', { name: 'Zoom in' })
      .locator('xpath=ancestor::div[contains(@class,"justify-between")][1]');
    await expect(toolbar.getByText(/Arrives in/)).toHaveCount(0);
    await expect(page.getByTestId('screen-action-dock')).toBeVisible();
  });
});
