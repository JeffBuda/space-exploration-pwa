/**
 * Phone: a tap on the map only selects. The selection sheet names what was picked and holds the
 * one button that commits it (chart a course, add a stop, scan, go there). Its handle opens the
 * details, an empty tap closes it, and it never covers the rail or the dock. Geometry and ARIA
 * only, no pixel snapshots.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { settleLayout } from './helpers/settle';
import { SOL_BODY, baseSeed } from './helpers/phaseScenarios';
import { panIntoView, zoomOutToSector } from './helpers/mapView';
import {
  UAT_UNIVERSE,
  getFrontierNeighborId,
  getKnownIdsAfterScan,
  nodeName,
} from './helpers/universe';

const n1 = getFrontierNeighborId();
const n2 = UAT_UNIVERSE.universeEdges
  .filter((e) => e.sourceId === n1 || e.targetId === n1)
  .map((e) => (e.sourceId === n1 ? e.targetId : e.sourceId))
  .find((id) => id !== 'sol' && !UAT_UNIVERSE.revealedNodeIds.includes(id));
const N1_NAME = nodeName(n1);
const N2_NAME = nodeName(n2 ?? n1);

async function openSectorMap(page: Page) {
  const state = baseSeed({
    gamePhase: 'STAR_SYSTEM_HUB',
    activeRoute: [],
    revealedNodeIds: [...getKnownIdsAfterScan(n1)],
    scannedSystemIds: ['sol', n1],
  });
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('star-map-canvas')).toBeVisible();
  await zoomOutToSector(page);
  await settleLayout(page);
}

const sheetOf = (page: Page, name: string) => page.getByRole('region', { name: `${name} details` });

async function selectStar(page: Page, name: string): Promise<Locator> {
  const star = page.locator(`svg g[aria-label="${name}"]`);
  await panIntoView(page, star);
  await star.click();
  const sheet = sheetOf(page, name);
  await expect(sheet).toBeVisible();
  return sheet;
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('missing bounding box');
  return box;
}

test.describe('the selection sheet on a phone', () => {
  test('a tap selects a star and nothing is charted until the button is pressed', async ({
    page,
  }) => {
    await openSectorMap(page);
    const sheet = await selectStar(page, N1_NAME);
    await expect(sheet).toHaveAttribute('data-detent', 'peek');
    await expect(page.getByRole('button', { name: /^Route to / })).toHaveCount(0);

    await sheet.getByRole('button', { name: `Chart course to ${N1_NAME}` }).click();
    await expect(sheet).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: new RegExp(`^Route to ${N1_NAME}`) })
    ).toBeVisible();
  });

  test('the next star offers Add stop and extends the course', async ({ page }) => {
    test.skip(n2 === undefined, 'the frontier neighbour has no hidden neighbour');
    await openSectorMap(page);
    const first = await selectStar(page, N1_NAME);
    await first.getByRole('button', { name: `Chart course to ${N1_NAME}` }).click();

    const second = await selectStar(page, N2_NAME);
    await second.getByRole('button', { name: `Add stop at ${N2_NAME}` }).click();
    await expect(
      page.getByRole('button', { name: new RegExp(`^Route to ${N2_NAME}`) })
    ).toBeVisible();
    await expect(page.getByTestId('top-hud-bar')).toContainText(/2 stops/);
  });

  test('the ship’s own star frames it and says you are here, with no course button', async ({
    page,
  }) => {
    await openSectorMap(page);
    await page.getByTestId('star-map-canvas').getByRole('button', { name: /^Sol/ }).click();
    await expect(page.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
    const sheet = sheetOf(page, 'Sol');
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('You are here');
    await expect(sheet.getByRole('button', { name: /^(Chart course|Add stop)/ })).toHaveCount(0);
  });

  test('tapping empty space closes the sheet; so does its Close button', async ({ page }) => {
    await openSectorMap(page);
    const sheet = await selectStar(page, N1_NAME);
    const map = await boxOf(page.getByTestId('star-map-viewport'));
    await page.mouse.click(map.x + 6, map.y + 6);
    await expect(sheet).toHaveCount(0);

    const again = await selectStar(page, N1_NAME);
    await again.getByRole('button', { name: `Close ${N1_NAME}` }).click();
    await expect(again).toHaveCount(0);
  });

  test('the handle opens the details and closes them again', async ({ page }) => {
    await openSectorMap(page);
    const sheet = await selectStar(page, N1_NAME);
    await expect(sheet.getByRole('region', { name: `${N1_NAME} facts` })).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Show details' }).click();
    await expect(sheet).toHaveAttribute('data-detent', 'expanded');
    await expect(sheet.getByRole('region', { name: `${N1_NAME} facts` })).toBeVisible();
    await sheet.getByRole('button', { name: 'Hide details' }).click();
    await expect(sheet).toHaveAttribute('data-detent', 'peek');
  });

  test('the sheet sits inside the map column: clear of the rail, above the dock', async ({
    page,
  }) => {
    await openSectorMap(page);
    const sheet = await selectStar(page, N1_NAME);
    const box = await boxOf(sheet);
    const canvas = await boxOf(page.getByTestId('star-map-canvas'));
    const rail = await boxOf(page.getByTestId('map-side-rail'));
    expect(box.x, 'inside the screen on the left').toBeGreaterThanOrEqual(canvas.x - 0.5);
    expect(box.x + box.width, 'clear of the rail').toBeLessThanOrEqual(rail.x + 0.5);
    expect(box.y + box.height, 'above the foot of the map').toBeLessThanOrEqual(
      canvas.y + canvas.height + 0.5
    );
    await sheet.getByRole('button', { name: 'Show details' }).click();
    const open = await boxOf(sheet);
    expect(open.y, 'expanded sheet stays below the top of the map').toBeGreaterThanOrEqual(
      canvas.y - 0.5
    );
    expect(open.height, 'expanding grows the sheet').toBeGreaterThan(box.height);
  });

  test('its handle and buttons are 44px touch targets', async ({ page }) => {
    await openSectorMap(page);
    const sheet = await selectStar(page, N1_NAME);
    for (const name of ['Show details', `Chart course to ${N1_NAME}`, `Close ${N1_NAME}`]) {
      const box = await boxOf(sheet.getByRole('button', { name }));
      expect(box.height, `${name} height`).toBeGreaterThanOrEqual(43.5);
      expect(box.width, `${name} width`).toBeGreaterThanOrEqual(43.5);
    }
  });
});

test.describe('the selection sheet on a body', () => {
  test('an unscanned body reads Unscanned, offers Scan and promises elements after a scan', async ({
    page,
  }) => {
    const state = baseSeed({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [] });
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });
    const body = page.getByRole('button', { name: `Inspect ${SOL_BODY.name}`, exact: true });
    await panIntoView(page, body);
    await body.click();
    const sheet = sheetOf(page, SOL_BODY.name);
    await expect(sheet).toContainText('Unscanned');
    await expect(sheet.getByRole('button', { name: `Scan ${SOL_BODY.name}` })).toBeVisible();
    await sheet.getByRole('button', { name: 'Show details' }).click();
    await expect(sheet).toContainText('Scan to reveal its elements.');
  });
});
