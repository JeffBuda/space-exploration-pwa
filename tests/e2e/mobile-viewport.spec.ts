/**
 * UX-01: the mobile viewport contract. At every supported phone size the shell
 * itself never scrolls or overflows (only inner regions do), the map sheet's
 * route summary sits fully readable above its pinned action dock, and the
 * collapsed tab bar clears the home-indicator inset — no control is clipped,
 * covered by fixed chrome, or pushed off-screen (IMG_1108/1110/1114).
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { pressDrawerTab, pressSubTab } from './helpers/drawer';
import {
  expectCleanLayout,
  expectNoDocumentOverflow,
  expectVisibleWithoutScrolling,
} from './helpers/layoutAudit';
import {
  N1,
  PHASE_SCENARIOS,
  baseSeed,
  holdMinigameClock,
  hubSeed,
} from './helpers/phaseScenarios';

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
] as const;

const routed = baseSeed({ ...hubSeed, activeRoute: [N1] });

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} has no bounding box`);
  return box;
}

async function openRoutedMap(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
  await pressDrawerTab(page, 'Nav');
  await expect(page.getByTestId('star-map-canvas')).toBeVisible();
}

test.describe('Map sheet: route summary never clipped by the action dock', () => {
  for (const { width, height } of VIEWPORTS) {
    test(`route summary fully visible at ${width}x${height}`, async ({ page }) => {
      await openRoutedMap(page, width, height);
      await expectNoDocumentOverflow(page, `map sheet ${width}x${height}`);
      const peek = page.getByRole('button', { name: /Route to .+ · \d+ EN/ });
      await expectVisibleWithoutScrolling(peek, 'route summary (RoutePeek)');
      await expectVisibleWithoutScrolling(
        page.getByRole('button', { name: 'Begin Transit', exact: true }),
        'Begin Transit'
      );
      await expectVisibleWithoutScrolling(
        page.getByRole('button', { name: 'Clear', exact: true }),
        'Clear'
      );
      const peekBox = await peek.boundingBox();
      if (!peekBox) throw new Error('route summary (RoutePeek) has no bounding box');
      const dockBox = await boxOf(page, 'route-action-dock');
      expect(peekBox.y + peekBox.height, 'summary clears the dock').toBeLessThanOrEqual(
        dockBox.y + 0.5
      );
    });
  }

  test('short height: the route list scrolls inside the tab while shell and dock stay put', async ({
    page,
  }) => {
    await openRoutedMap(page, 320, 568);
    await pressSubTab(page, 'Route');
    const scroll = page.getByTestId('nav-scroll-area');
    const dims = await scroll.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      scrollTop: el.scrollTop,
    }));
    expect(dims.scrollHeight, 'map content overflows the short scroll area').toBeGreaterThan(
      dims.clientHeight
    );
    await scroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(dims.scrollTop);
    await expectNoDocumentOverflow(page, 'map sheet after inner scroll');
    await expectVisibleWithoutScrolling(
      page.getByRole('button', { name: /Route to .+ · \d+ EN/ }),
      'route summary after inner scroll'
    );
  });
});

test.describe('Shell contract across phases at short and reference heights', () => {
  for (const { width, height } of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
  ]) {
    for (const { name, state } of PHASE_SCENARIOS) {
      test(`${name} at ${width}x${height}: no page scroll, nothing clipped`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await holdMinigameClock(page, name);
        await seedGameRun(page, { state, lastTimestampMs: Date.now() });
        await expect(page.getByTestId('app-shell')).toBeVisible();
        await expectNoDocumentOverflow(page, `${name} ${width}x${height}`);
        await expectCleanLayout(page, `${name} ${width}x${height}`);
      });
    }
  }
});

test.describe('Safe-area bottom: tab bar and dock clear the home indicator', () => {
  test('collapsed drawer bottom sits on the viewport edge, dock above it', async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await page.evaluate(() => document.documentElement.style.setProperty('--sab', '34px'));
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('no viewport');
    const drawerBox = page.getByTestId('bottom-drawer');
    // The sheet animates its height (250ms), so poll until the inset-inclusive
    // height (3.5rem tab bar + 34px safe-area) has settled.
    await expect
      .poll(async () => {
        const box = await drawerBox.boundingBox();
        return box?.height ?? 0;
      })
      .toBeGreaterThanOrEqual(56 + 34 - 1);
    const drawer = await boxOf(page, 'bottom-drawer');
    expect(drawer.y + drawer.height, 'drawer bottom on viewport edge').toBeCloseTo(
      viewport.height,
      0
    );
    const dock = await boxOf(page, 'screen-action-dock');
    expect(dock.y + dock.height, 'action dock clears the drawer overlay').toBeLessThanOrEqual(
      drawer.y + 0.5
    );
  });
});
