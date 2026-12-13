/**
 * UX-01 — usable iPhone viewport; nothing clipped, covered, or page-scrolled.
 *
 * Contract (docs/UX/BEFORE_AFTER_MOBILE_UX.md §UX-01): one vertical layout —
 * safe-area HUD → flexible content → help + phase dock → bottom nav — proven at
 * 320×568, 375×667, 390×844 and 430×932. The shell itself never page-scrolls;
 * overflow lives only in deliberate inner scrollers (screen main, drawer panels,
 * the Nav panel). The route cost summary must stay reachable above the pinned
 * Nav dock (scrolling the Nav panel if needed), never cut off behind it.
 */
import { test, expect, type Page } from '@playwright/test';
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

/** The route telemetry header is fully on screen and tappable at its centre. */
async function expectTelemetryReachable(page: Page): Promise<void> {
  const header = page.getByTestId('route-telemetry-header');
  await expect(header, 'route telemetry header missing').toBeVisible();
  // Scroll the Nav panel itself until the header sits at the top of the panel area.
  await page.getByTestId('nav-scroll-area').evaluate((scroller) => {
    const el = scroller.querySelector('[data-testid="route-telemetry-header"]');
    if (!el) return;
    const delta = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTop += delta;
  });
  await expect(
    header,
    'telemetry header not fully in viewport after scrolling the Nav panel'
  ).toBeInViewport({
    ratio: 1,
  });
  const clear = await header.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const dock = document
      .querySelector('[data-testid="route-action-dock"]')
      ?.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      aboveDock: !dock || r.bottom <= dock.top + 1,
      tappable: hit !== null && (el.contains(hit) || hit.contains(el)),
    };
  });
  expect(clear.aboveDock, 'telemetry header bottom must sit above the pinned route dock').toBe(
    true
  );
  expect(clear.tappable, 'telemetry header centre is covered by another element').toBe(true);
}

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

    test('Nav: clean layout and route telemetry reachable above the pinned dock', async ({
      page,
    }) => {
      await seedGameRun(page, { state: routedSeed, lastTimestampMs: Date.now() });
      await pressDrawerTab(page, 'Nav');
      await expectCleanLayout(page, `Nav open ${vp.width}x${vp.height}`);
      await expectVisibleWithoutScrolling(
        page.getByRole('button', { name: 'Engage warp', exact: true }),
        'Engage warp'
      );
      // At taller viewports the cost header must not even need the panel scroll.
      if (vp.height >= 667) {
        await expect(
          page.getByTestId('route-telemetry-header'),
          'telemetry fully visible unscrolled'
        ).toBeInViewport({ ratio: 1 });
      }
      await expectTelemetryReachable(page);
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
