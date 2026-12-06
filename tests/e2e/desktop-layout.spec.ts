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
    expect(t.width).toBeGreaterThanOrEqual(44);
    expect(t.height).toBeGreaterThanOrEqual(44);
    await toggle.click();
    await expect(page.getByTestId('deck-command-pane')).toHaveCount(0);
    const full = await box(page.getByTestId('deck-map-pane'));
    expect(full.width).toBeGreaterThanOrEqual(1440 - 2);
    await toggle.click();
    await expect(page.getByTestId('deck-command-pane')).toBeVisible();
    const split = await box(page.getByTestId('deck-map-pane'));
    expect(split.width).toBeLessThan(1000);
  });

  test('console tabs switch without opening a drawer', async ({ page }) => {
    await openDeck(page);
    await page.getByRole('tab', { name: 'Codex' }).click();
    await expect(page.getByRole('tab', { name: 'Codex' })).toHaveAttribute('data-state', 'active');
    await expect(page.getByTestId('bottom-drawer')).toHaveCount(0);
  });
});
