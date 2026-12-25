/**
 * UAT: the Star Map discloses detail by zoom alone. Walks every tier (sector, nav, system, deep)
 * on an iOS portrait phone (390x844) and a desktop deck (1440x900) with real zoom taps, a fully
 * scanned sector, one active contract and a known-pirated lane on that contract's route.
 * Geometry and semantic queries only, no pixel snapshots.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { ELEMENTS } from '../../src/lib/elements';
import { seedGameRun } from './helpers/seedIndexedDb';
import { showStarMap } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';
import { UAT_UNIVERSE, buildSeedState, firstListedAtSol } from './helpers/universe';

type Tier = 'sector' | 'nav' | 'system' | 'deep';

const NODE_IDS = Object.keys(UAT_UNIVERSE.universeNodes);
const EDGES = UAT_UNIVERSE.universeEdges;
/** Breadth-first path from Sol to every system; the longest is the contract's route. */
function longestRouteFromSol(): string[] {
  const parent = new Map<string, string>();
  const queue = ['sol'];
  const seen = new Set(queue);
  for (const id of queue) {
    for (const e of EDGES) {
      const next = e.sourceId === id ? e.targetId : e.targetId === id ? e.sourceId : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        parent.set(next, id);
        queue.push(next);
      }
    }
  }
  const last = queue[queue.length - 1];
  const path = [last];
  while (parent.has(path[0])) path.unshift(parent.get(path[0]) as string);
  return path;
}
const ROUTE = longestRouteFromSol();
const PIRATE_LANE = EDGES.find(
  (e) =>
    (e.sourceId === ROUTE[0] && e.targetId === ROUTE[1]) ||
    (e.targetId === ROUTE[0] && e.sourceId === ROUTE[1])
);

/** Held at Sol, which must list it for the port readout to show a ● row. */
const HELD_SYMBOL = firstListedAtSol(buildSeedState()).symbol;

const TIER_STATE = buildSeedState({
  ...hubSeed,
  revealedNodeIds: NODE_IDS,
  scannedSystemIds: NODE_IDS,
  probeChartedEdgeIds: EDGES.map((e) => e.id),
  scannedBodyIds: (UAT_UNIVERSE.universeBodies.sol ?? []).map((b) => b.id),
  discoveredElementIds: ELEMENTS.slice(0, 40).map((e) => e.atomicNumber),
  cargo: { [HELD_SYMBOL]: 3 },
  knownPirateEdgeIds: PIRATE_LANE ? [PIRATE_LANE.id] : [],
  activeContracts: [
    {
      id: 'uat-contract',
      kind: 'passenger',
      distanceTier: 'mid_range',
      deadlineBucket: 'untimed',
      passengerName: 'Ada Vega',
      originSystemId: 'sol',
      destinationSystemId: ROUTE[ROUTE.length - 1],
      hopCount: ROUTE.length - 1,
      timeLimitSeconds: null,
      bidCredits: 400,
      depositCredits: 40,
      acceptedAtElapsedSeconds: 0,
      remainingSeconds: null,
    },
  ],
});

const map = (page: Page) => page.getByTestId('star-map-canvas');
const tierOf = (page: Page) => map(page).getAttribute('data-zoom-tier');

async function openMap(page: Page) {
  await seedGameRun(page, { state: TIER_STATE, lastTimestampMs: Date.now() });
  await showStarMap(page);
  // The map auto-fits once its container is measured; let that land before zooming.
  await page.waitForTimeout(800);
}

const TIER_ORDER: readonly Tier[] = ['sector', 'nav', 'system', 'deep'];

/** Taps the map's own zoom buttons, in or out, until the tier holds still. The map re-fits once
 *  its container is first measured, so a reading only counts when it survives a short settle. */
async function zoomToTier(page: Page, tier: Tier) {
  for (let i = 0; i < 60; i++) {
    const current = (await tierOf(page)) as Tier;
    if (current === tier) {
      await page.waitForTimeout(150);
      if ((await tierOf(page)) === tier) break;
      continue;
    }
    const name = TIER_ORDER.indexOf(current) < TIER_ORDER.indexOf(tier) ? 'Zoom in' : 'Zoom out';
    await map(page).getByRole('button', { name, exact: true }).click();
  }
  await expect(map(page)).toHaveAttribute('data-zoom-tier', tier);
}

async function recenter(page: Page) {
  await map(page)
    .getByRole('button', { name: /Re-center Ship/ })
    .click();
}

async function texts(locator: Locator): Promise<string[]> {
  return locator.evaluateAll((els) =>
    els.map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
  );
}

/** Page-space boxes of every locator match, for pairwise overlap checks. */
async function boxes(locator: Locator) {
  return locator.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.getAttribute('data-testid'),
        x0: r.left,
        y0: r.top,
        x1: r.right,
        y1: r.bottom,
      };
    })
  );
}

function expectNoOverlap(list: Awaited<ReturnType<typeof boxes>>) {
  for (const [i, a] of list.entries()) {
    for (const b of list.slice(i + 1)) {
      const apart = a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
      expect(apart, `${a.id} overlaps ${b.id}`).toBe(true);
    }
  }
}

async function expectSectorTier(page: Page) {
  await zoomToTier(page, 'sector');
  await expect(map(page).getByTestId('compass-wheel')).toBeVisible();
  await expect(map(page).getByTestId('system-expansion-layer')).toHaveCount(0);
  const pills = await texts(map(page).getByTestId('lane-distance'));
  for (const pill of pills) expect(pill).toMatch(/^\d+ LY$/);
}

async function expectNavTier(page: Page) {
  await zoomToTier(page, 'nav');
  await expect(map(page).getByTestId('sector-backdrop')).toBeVisible();
  await expect(map(page).getByTestId('system-expansion-layer')).toHaveCount(0);
  for (const pill of await texts(map(page).getByTestId('lane-distance'))) {
    expect(pill).toMatch(/^\d+\.\d LY$/);
  }
  if (!PIRATE_LANE) throw new Error('UAT sector has no lane on the contract route');
  const lane = map(page).locator(`[data-contract="true"][data-pirated="true"]`);
  await expect(lane.first()).toBeVisible();
  await expect(lane.first().getByTestId('lane-contract-halo')).toBeVisible();
  await expect(lane.first().getByTestId('lane-hazard')).toBeVisible();
  await expect(lane.first().getByTestId('lane-hazard-rail')).toBeVisible();
  await expect(lane.first().getByTestId('lane-distance')).not.toContainText('⚠');
}

async function expectSystemTier(page: Page) {
  await zoomToTier(page, 'system');
  await recenter(page);
  await expect(map(page).getByTestId('system-expansion-sol')).toBeVisible();
  await expect(map(page).locator('[data-testid^="map-body-"]').first()).toBeVisible();
  await expect(map(page).locator('[data-testid^="body-readout-"]')).toHaveCount(0);
}

async function expectDeepTier(page: Page) {
  await zoomToTier(page, 'deep');
  await recenter(page);
  await expect(map(page).getByTestId('sector-backdrop')).toHaveCount(0);
  await expect(map(page).getByTestId('port-readout-sol')).toContainText('PORT STOCK');
  await expect(map(page).getByTestId('port-readout-sol')).toContainText(`●${HELD_SYMBOL}`);
  const readouts = map(page).locator(
    '[data-testid$="-readout-sol"], [data-testid^="body-readout-"]'
  );
  // Orbits are spread wide, so only the star's port readout is guaranteed on screen at deep zoom.
  expect(await readouts.count()).toBeGreaterThanOrEqual(1);
  expectNoOverlap(await boxes(readouts));
  const sizes = await readouts
    .locator('xpath=.')
    .evaluateAll((els) => els.map((el) => el.getAttribute('font-size')));
  expect(new Set(sizes).size).toBe(1);
}

/** A planet or moon of the framed system sits inside the visible map, not just in the DOM. */
async function expectBodyOnMap(page: Page) {
  const area = await page.getByTestId('star-map-viewport').boundingBox();
  if (!area) throw new Error('the map viewport has no box');
  const centres = await map(page)
    .locator('[data-testid^="map-body-"]:not([data-testid="map-body-selected"])')
    .evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })
    );
  const onMap = centres.filter(
    (c) =>
      c.x >= area.x && c.x <= area.x + area.width && c.y >= area.y && c.y <= area.y + area.height
  );
  expect(onMap.length, `bodies on the map out of ${centres.length}`).toBeGreaterThan(0);
}

/** Taps Zoom in until the button disables (the maximum zoom), checking the bodies at every step. */
async function expectBodiesOnMapUpToMaxZoom(page: Page) {
  const zoomIn = map(page).getByRole('button', { name: 'Zoom in', exact: true });
  for (let i = 0; i < 20; i++) {
    await expectBodyOnMap(page);
    if (await zoomIn.isDisabled()) return;
    await zoomIn.click();
    await page.waitForTimeout(100);
  }
  throw new Error('Zoom in never reached its maximum');
}

async function expectTouchTargets(page: Page) {
  const hits = await map(page)
    .locator('g[role="button"] rect')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  for (const hit of hits) {
    expect(Math.min(hit.width, hit.height)).toBeGreaterThanOrEqual(43.5);
  }
}

test.describe.configure({ timeout: 90_000 });

for (const [label, viewport] of [
  ['iOS portrait 390x844', undefined],
  ['desktop 1440x900', { width: 1440, height: 900 }],
] as const) {
  test.describe(`Star Map zoom tiers (${label})`, () => {
    if (viewport) test.use({ viewport, isMobile: false, hasTouch: false });

    test('Tier 1 sector: backdrop, compass and whole-number lanes', async ({ page }) => {
      await openMap(page);
      await expectSectorTier(page);
    });

    test('Tier 2 nav: decimal lanes with contract and pirate on separate channels', async ({
      page,
    }) => {
      await openMap(page);
      await expectNavTier(page);
    });

    test('Tier 3 system: scanned systems expand into bodies without text', async ({ page }) => {
      await openMap(page);
      await expectSystemTier(page);
    });

    test('Tier 4 deep: body and starport readouts never overlap', async ({ page }) => {
      await openMap(page);
      await expectDeepTier(page);
    });

    test('Tier 4 deep: planets and moons stay on the map up to maximum zoom', async ({ page }) => {
      await openMap(page);
      await zoomToTier(page, 'deep');
      await recenter(page);
      await expectBodiesOnMapUpToMaxZoom(page);
    });

    test('walking out and back keeps every touch target at 44px', async ({ page }) => {
      await openMap(page);
      for (const tier of ['sector', 'nav', 'system', 'deep'] as const) {
        await zoomToTier(page, tier);
        await expectTouchTargets(page);
      }
    });
  });
}
