/**
 * The Star Map is the main screen and every secondary loop is a sheet over it: inspecting never
 * changes the game phase, a tap only selects (the sheet's button commits), a
 * dismissible sheet folds to a peek bar, a blocking sheet cannot be dismissed, and aborting the
 * transit confirmation keeps the course. Geometry and ARIA only, no pixel snapshots.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { minimizePhaseSheet, showStarMap } from './helpers/drawer';
import { N1, PHASE_SCENARIOS, SOL_BODY, baseSeed, hubSeed } from './helpers/phaseScenarios';
import { panIntoView, zoomOutToSector } from './helpers/mapView';

const routed = baseSeed({ ...hubSeed, activeRoute: [N1] });

const routePeek = (page: Page) => page.getByRole('button', { name: /^Route to / });

function scenario(name: string) {
  const found = PHASE_SCENARIOS.find((s) => s.name === name);
  if (!found) throw new Error(`missing ${name} scenario`);
  return found.state;
}

test.describe('Inspect-first selection at a star system hub', () => {
  test('the hub is the live map framed on the system, with no sheet, and never changes the phase', async ({
    page,
  }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await showStarMap(page);
    await expect(page.getByTestId('top-hud-bar')).toContainText('Star System Hub');
    await expect(page.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
    await expect(page.getByTestId('phase-sheet')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Back to Spaceport/ })).toBeVisible();
  });

  test('picking a body opens its sheet with a Scan or Go to button; Close clears it', async ({
    page,
  }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    const body = page.getByRole('button', { name: `Inspect ${SOL_BODY.name}`, exact: true });
    await panIntoView(page, body);
    await body.click();
    const sheet = page.getByRole('region', { name: `${SOL_BODY.name} details` });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('button', { name: /^(Scan|Go to) / })).toBeVisible();
    await expect(page.getByTestId('top-hud-bar')).toContainText('Star System Hub');
    await sheet.getByRole('button', { name: `Close ${SOL_BODY.name}` }).click();
    await expect(sheet).toHaveCount(0);
  });

  test('zooming out hides the hub’s actions; tapping the ship’s own star frames it again', async ({
    page,
  }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    const canvas = page.getByTestId('star-map-canvas');
    await zoomOutToSector(page);
    await expect(page.getByRole('button', { name: /Back to Spaceport/ })).toHaveCount(0);
    await canvas.getByRole('button', { name: /^Sol/ }).click();
    await expect(canvas).toHaveAttribute('data-zoom-tier', 'deep');
    await expect(page.getByRole('button', { name: /Back to Spaceport/ })).toBeVisible();
    await expect(page.getByTestId('top-hud-bar')).toContainText('Star System Hub');
  });
});

test.describe('Transit confirmation', () => {
  test('Abort closes the confirmation and keeps the plotted course', async ({ page }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await page.getByRole('button', { name: 'Begin Transit', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: /^Transit to / });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Abort', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(routePeek(page)).toBeVisible();
    await expect(page.getByTestId('top-hud-bar')).toContainText('Star System Hub');
  });
});

test.describe('Phase sheets over the map', () => {
  test('a Spaceport sheet folds to a peek bar that restores it, with the phase unchanged', async ({
    page,
  }) => {
    await seedGameRun(page, { state: scenario('SPACEPORT_WELCOME'), lastTimestampMs: Date.now() });
    await expect(page.getByTestId('phase-sheet')).toBeVisible();

    await minimizePhaseSheet(page);
    await expect(page.getByTestId('phase-sheet')).toHaveCount(0);
    await expect(page.getByTestId('top-hud-bar')).toContainText('In Spaceport');

    await page.getByTestId('phase-sheet-peek').getByRole('button').click();
    await expect(page.getByTestId('phase-sheet')).toBeVisible();
  });

  test('the folded sheet leaves the route peek in reach above it', async ({ page }) => {
    await seedGameRun(page, {
      state: baseSeed({ gamePhase: 'SPACEPORT_WELCOME', activeRoute: [N1] }),
      lastTimestampMs: Date.now(),
    });
    await minimizePhaseSheet(page);
    const peek = routePeek(page);
    await expect(peek).toBeVisible();
    const route = await peek.boundingBox();
    const bar = await page.getByTestId('phase-sheet-peek').boundingBox();
    if (!route || !bar) throw new Error('missing peek boxes');
    expect(bar.y + bar.height, 'sheet peek bar rests above the route peek').toBeLessThanOrEqual(
      route.y + 0.5
    );
  });

  test('a blocking mining sheet cannot be folded or dismissed and locks the map', async ({
    page,
  }) => {
    await seedGameRun(page, { state: scenario('LANDED_MINING'), lastTimestampMs: Date.now() });
    const sheet = page.getByTestId('phase-sheet');
    await expect(sheet).toHaveAttribute('data-locked', 'true');
    await expect(page.getByRole('button', { name: /^Minimize / })).toHaveCount(0);

    await page.getByTestId('phase-sheet-scrim').click({ position: { x: 20, y: 20 } });
    await expect(sheet).toBeVisible();
    await expect(page.getByTestId('phase-sheet-peek')).toHaveCount(0);
    await expect(page.locator('[inert] [data-testid="star-map-canvas"]')).toHaveCount(1);
  });
});
