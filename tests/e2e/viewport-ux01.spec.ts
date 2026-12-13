/**
 * UX-01 — usable iPhone viewport; nothing clipped, covered, or page-scrolled.
 *
 * Contract (docs/UX/BEFORE_AFTER_MOBILE_UX.md §UX-01): one vertical layout —
 * safe-area HUD → flexible content → help + phase dock → bottom nav — proven at
 * 320×568, 375×667, 390×844 and 430×932. The shell itself never page-scrolls;
 * overflow lives only in deliberate inner scrollers (screen main, drawer panels,
 * the Nav panel). Nav is split into Chart (full-height map with route costs
 * drawn on the canvas) and Route (hop list) sub-tabs above the pinned dock;
 * Launch Probe lives in Cargo > Probes.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { DRAWER_TABS, collapseDrawer, pressDrawerTab } from './helpers/drawer';
import { expectCleanLayout, expectVisibleWithoutScrolling } from './helpers/layoutAudit';
import { baseSeed, hubSeed, N1 } from './helpers/phaseScenarios';

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
] as const;

const routedSeed = baseSeed({ ...hubSeed, activeRoute: [N1] });

for (const vp of VIEWPORTS) {
  test.describe(`UX-01 at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('hub: clean layout, no shell page scroll, dock CTAs visible at 48px+', async ({
      page,
    }) => {
      await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
      await expectCleanLayout(page, `hub collapsed ${vp.width}x${vp.height}`);

      const shell = await page.evaluate(() => ({
        docScrollH: document.documentElement.scrollHeight,
        innerH: innerHeight,
        scrollY,
      }));
      expect(
        shell.docScrollH,
        'document must not grow past the viewport (no page scroll)'
      ).toBeLessThanOrEqual(shell.innerH + 1);
      expect(shell.scrollY, 'window must stay at scroll 0').toBe(0);

      const dockButtons = page.getByTestId('screen-action-dock').locator('button');
      const count = await dockButtons.count();
      expect(count, 'hub dock should render CTAs').toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const box = await dockButtons.nth(i).boundingBox();
        if (!box) throw new Error(`dock button ${i} has no box`);
        expect(box.height, `dock button ${i} height`).toBeGreaterThanOrEqual(48);
        expect(box.y + box.height, `dock button ${i} bottom inside viewport`).toBeLessThanOrEqual(
          vp.height + 1
        );
      }
    });

    test('Nav: full-height Chart with canvas route costs, Route sub-tab list, pinned dock', async ({
      page,
    }) => {
      await seedGameRun(page, { state: routedSeed, lastTimestampMs: Date.now() });
      await pressDrawerTab(page, 'Nav');
      await expectCleanLayout(page, `Nav Chart ${vp.width}x${vp.height}`);
      await expectVisibleWithoutScrolling(
        page.getByRole('button', { name: 'Engage warp', exact: true }),
        'Engage warp'
      );

      // Chart owns the panel height; the old telemetry row is gone — costs are on the canvas.
      const canvas = await page.getByTestId('star-map-canvas').boundingBox();
      if (!canvas) throw new Error('star map canvas has no box');
      expect(canvas.height, 'chart canvas height').toBeGreaterThanOrEqual(240);
      await expect(page.getByTestId('route-telemetry-header')).toHaveCount(0);
      await expect(page.getByText('4 EN · 4m'), 'route totals under the final node').toBeVisible();
      await expect(
        page.getByText('4 EN', { exact: true }),
        'cumulative cost at hop 1'
      ).toBeVisible();

      // Route sub-tab swaps the canvas for the hop list; the dock stays pinned.
      await page.getByRole('radio', { name: 'Route' }).click();
      await expectCleanLayout(page, `Nav Route ${vp.width}x${vp.height}`);
      await expect(page.getByText('Anchored Itinerary (1 Hops)')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Remove / })).toBeVisible();
      await expectVisibleWithoutScrolling(
        page.getByRole('button', { name: 'Engage warp', exact: true }),
        'Engage warp on Route sub-tab'
      );

      // Back to Chart; the choice is remembered by the shell across drawer reopen.
      await page.getByRole('radio', { name: 'Chart' }).click();
      await collapseDrawer(page);
      await pressDrawerTab(page, 'Nav');
      await expect(
        page.getByTestId('star-map-canvas'),
        'Chart remembered after reopen'
      ).toBeVisible();
      await collapseDrawer(page);

      // Launch Probe now lives in Cargo > Probes.
      await pressDrawerTab(page, 'Cargo');
      await page.getByRole('radio', { name: 'Probes' }).click();
      await expectCleanLayout(page, `Cargo Probes ${vp.width}x${vp.height}`);
      await expect(
        page.getByTestId('bottom-drawer').getByRole('button', { name: /^Launch Probe/ }),
        'Launch Probe in Cargo > Probes'
      ).toBeVisible();
    });

    test('collapsed tab bar: every tab inside the viewport at 44px+', async ({ page }) => {
      await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
      for (const tab of DRAWER_TABS) {
        const box = await page.getByRole('tab', { name: tab, exact: true }).boundingBox();
        if (!box) throw new Error(`${tab} tab has no box`);
        expect(box.x, `${tab} tab left inside viewport`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${tab} tab right inside viewport`).toBeLessThanOrEqual(
          vp.width + 1
        );
        expect(box.width, `${tab} tab width`).toBeGreaterThanOrEqual(44);
        expect(box.height, `${tab} tab height`).toBeGreaterThanOrEqual(44);
      }
    });
  });
}

test.describe('UX-01 at 320x568 (tightest viewport)', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test('every drawer tab opens clean: nothing clipped, covered or off-screen', async ({ page }) => {
    await seedGameRun(page, { state: routedSeed, lastTimestampMs: Date.now() });
    for (const tab of DRAWER_TABS) {
      await pressDrawerTab(page, tab);
      await expectCleanLayout(page, `320x568 / ${tab} tab open`);
      await collapseDrawer(page);
    }
  });
});
