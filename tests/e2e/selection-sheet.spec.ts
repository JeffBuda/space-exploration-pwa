/**
 * Phone: tap selects, a button commits. A tapped star or body opens one selection sheet over the
 * map; its single button charts, scans or goes there, and nothing changes until it is pressed.
 * Geometry and ARIA only, no pixel snapshots.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { settleLayout } from './helpers/settle';
import { N1, SOL_BODY, baseSeed, hubSeed } from './helpers/phaseScenarios';
import {
  UAT_UNIVERSE,
  getFrontierNeighborId,
  getKnownIdsAfterScan,
  INITIAL_KNOWN_IDS,
  nodeName,
} from './helpers/universe';
import { panIntoView, pressStarCourseAction, zoomOutToSector } from './helpers/mapView';

const MIN_TOUCH_PX = 44;
const noCourse = baseSeed({ gamePhase: 'STAR_SYSTEM_HUB' });

/** The sector with `id` marked as arrived at: known, and no longer a frontier. */
function nodesAfterVisiting(id: string) {
  const node = UAT_UNIVERSE.universeNodes[id];
  if (!node) throw new Error(`no generated system ${id}`);
  return {
    ...UAT_UNIVERSE.universeNodes,
    [id]: { ...node, isDiscovered: true, isFrontier: false },
  };
}

async function open(page: Page, state: unknown) {
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('star-map-canvas')).toBeVisible();
  await settleLayout(page);
}

const star = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });
const sheetOf = (page: Page, name: string) => page.getByRole('region', { name: `${name} details` });
const routePeek = (page: Page) => page.getByRole('button', { name: /^Route to / });

async function tapStar(page: Page, name: string): Promise<Locator> {
  const target = star(page, name);
  await panIntoView(page, target);
  await target.click();
  return sheetOf(page, name);
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('no bounding box');
  return box;
}

test.describe('Tapping a star on a phone', () => {
  test('opens its sheet at the peek with a Chart course button, and charts nothing yet', async ({
    page,
  }) => {
    await open(page, noCourse);
    await zoomOutToSector(page);
    const sheet = await tapStar(page, nodeName(N1));
    await expect(sheet).toHaveAttribute('data-detent', 'peek');
    await expect(
      sheet.getByRole('button', { name: `Chart course to ${nodeName(N1)}` })
    ).toBeVisible();
    await expect(routePeek(page)).toHaveCount(0);
    await expect(page.getByTestId('top-hud-bar')).toContainText('Star System Hub');
  });

  test('its button charts the hop and folds the sheet away', async ({ page }) => {
    await open(page, noCourse);
    await zoomOutToSector(page);
    const sheet = await tapStar(page, nodeName(N1));
    await pressStarCourseAction(page, nodeName(N1));
    await expect(routePeek(page)).toBeVisible();
    await expect(sheet).toHaveCount(0);
  });

  test('the next star offers Add stop at the end of the charted course', async ({ page }) => {
    const first = getFrontierNeighborId();
    const second = UAT_UNIVERSE.universeEdges
      .filter((e) => e.sourceId === first || e.targetId === first)
      .map((e) => (e.sourceId === first ? e.targetId : e.sourceId))
      .find((id) => id !== 'sol' && !INITIAL_KNOWN_IDS.includes(id));
    if (!second) throw new Error('the frontier neighbour has no hidden neighbour');
    await open(
      page,
      baseSeed({
        gamePhase: 'STAR_SYSTEM_HUB',
        revealedNodeIds: [...getKnownIdsAfterScan(first)],
        scannedSystemIds: ['sol', first],
      })
    );
    await zoomOutToSector(page);
    await tapStar(page, nodeName(first));
    await pressStarCourseAction(page, nodeName(first));
    const sheet = await tapStar(page, nodeName(second));
    await expect(
      sheet.getByRole('button', { name: `Add stop at ${nodeName(second)}` })
    ).toBeVisible();
    await pressStarCourseAction(page, nodeName(second));
    await expect(routePeek(page)).toContainText(nodeName(second));
  });

  test('the ship’s own star frames it and opens its sheet without clearing the course', async ({
    page,
  }) => {
    await open(page, hubSeed);
    await zoomOutToSector(page);
    const canvas = page.getByTestId('star-map-canvas');
    await star(page, 'Sol').click();
    await expect(canvas).toHaveAttribute('data-zoom-tier', 'deep');
    await expect(sheetOf(page, 'Sol')).toBeVisible();
    await expect(routePeek(page)).toBeVisible();
  });

  test('a tap on empty space closes the sheet', async ({ page }) => {
    await open(page, noCourse);
    await zoomOutToSector(page);
    const sheet = await tapStar(page, nodeName(N1));
    await expect(sheet).toBeVisible();
    const map = await boxOf(page.getByTestId('star-map-viewport'));
    await page.mouse.click(map.x + 6, map.y + 6);
    await expect(sheet).toHaveCount(0);
  });
});

test.describe('The selection sheet’s details and geometry', () => {
  test('the handle expands an unscanned body to what is hidden until it is scanned', async ({
    page,
  }) => {
    await open(page, noCourse);
    const body = page.getByRole('button', { name: `Inspect ${SOL_BODY.name}`, exact: true });
    await panIntoView(page, body);
    await body.click();
    const sheet = sheetOf(page, SOL_BODY.name);
    await expect(sheet).toHaveAttribute('data-detent', 'peek');
    await expect(sheet).not.toContainText('Scan to reveal');
    const toggle = sheet.getByRole('button', { name: `Show details of ${SOL_BODY.name}` });
    await toggle.click();
    await expect(sheet).toHaveAttribute('data-detent', 'expanded');
    await expect(sheet).toContainText('Unscanned');
    await expect(sheet).toContainText('Scan to reveal');
    await sheet.getByRole('button', { name: `Hide details of ${SOL_BODY.name}` }).click();
    await expect(sheet).toHaveAttribute('data-detent', 'peek');
  });

  test('a star never visited says so and lists no bodies', async ({ page }) => {
    await open(page, noCourse);
    await zoomOutToSector(page);
    const sheet = await tapStar(page, nodeName(N1));
    await sheet.getByRole('button', { name: `Show details of ${nodeName(N1)}` }).click();
    await expect(sheet.getByText('Visited')).toBeVisible();
    await expect(sheet.getByText('No', { exact: true })).toBeVisible();
    await expect(sheet.getByTestId('system-body-list')).toHaveCount(0);
  });

  test('a visited star lists its bodies, the scanned one with its elements and the rest unscanned', async ({
    page,
  }) => {
    const bodies = UAT_UNIVERSE.universeBodies[N1] ?? [];
    const [scanned, ...rest] = bodies;
    if (!scanned) throw new Error('the first neighbour has no bodies');
    await open(
      page,
      baseSeed({
        gamePhase: 'STAR_SYSTEM_HUB',
        universeNodes: nodesAfterVisiting(N1),
        visitedSystemIds: ['sol', N1],
        scannedBodyIds: [scanned.id],
      })
    );
    await zoomOutToSector(page);
    const sheet = await tapStar(page, nodeName(N1));
    await sheet.getByRole('button', { name: `Show details of ${nodeName(N1)}` }).click();
    const list = sheet.getByTestId('system-body-list');
    await expect(sheet.getByText('Yes', { exact: true })).toBeVisible();
    await expect(list).toContainText(`1 of ${String(bodies.length)} scanned`);
    await expect(list.getByTestId('system-body-line')).toHaveCount(bodies.length);
    await expect(list.getByText('Not scanned')).toHaveCount(rest.length);
    const first = list.getByTestId('system-body-line').first();
    await expect(first).toContainText(scanned.name);
    for (const symbol of scanned.minableElements) {
      await expect(first.getByText(symbol, { exact: true })).toBeVisible();
    }
  });

  test('the sheet sits on the map’s bottom edge, inside the screen, with 44px controls', async ({
    page,
  }) => {
    await open(page, noCourse);
    await zoomOutToSector(page);
    const sheet = await tapStar(page, nodeName(N1));
    const box = await boxOf(sheet);
    const map = await boxOf(page.getByTestId('star-map-viewport'));
    const screen = page.viewportSize();
    if (!screen) throw new Error('no viewport size');
    expect(box.x, 'left edge on screen').toBeGreaterThanOrEqual(-0.5);
    expect(box.x + box.width, 'right edge on screen').toBeLessThanOrEqual(screen.width + 0.5);
    expect(box.y, 'top edge on the map').toBeGreaterThanOrEqual(map.y - 0.5);
    expect(box.y + box.height, 'bottom edge on the map’s own').toBeCloseTo(map.y + map.height, 0);
    expect(box.y + box.height, 'bottom edge on screen').toBeLessThanOrEqual(screen.height + 0.5);
    for (const name of [
      `Chart course to ${nodeName(N1)}`,
      `Show details of ${nodeName(N1)}`,
      `Close ${nodeName(N1)}`,
    ]) {
      const control = await boxOf(sheet.getByRole('button', { name }));
      expect(control.width, `${name} width`).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
      expect(control.height, `${name} height`).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
    }
  });

  test('the sheet leaves the zoom rail reachable', async ({ page }) => {
    await open(page, noCourse);
    await zoomOutToSector(page);
    const sheet = await tapStar(page, nodeName(N1));
    const rail = await boxOf(page.getByTestId('map-side-rail'));
    const box = await boxOf(sheet);
    expect(box.x + box.width, 'the sheet stops before the rail').toBeLessThanOrEqual(rail.x + 0.5);
  });
});
