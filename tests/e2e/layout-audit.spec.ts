/**
 * Layout audit (Chromium + WebKit, iPhone 14 390x844).
 *
 * The earlier suites asserted "the button is visible" and "dock sits above the drawer",
 * and the UAT helpers fired `dispatchEvent('click')`, so a drawer clipped to 52px, CTAs
 * pushed below the fold, and a HUD flush against the iOS status bar all shipped green.
 *
 * This spec walks EVERY game phase x EVERY drawer tab and asks the browser, for each
 * control: is it clipped? is it covered? is it off-screen? (helpers/layoutAudit.ts) —
 * plus the shell-level contracts the audit cannot express:
 *   - the drawer is an overlay: opening it never moves the screen's content or dock
 *   - the Top HUD clears the iOS safe-area inset and is never flush with the top edge
 *   - Map dock Begin Transit / Clear are visible without scrolling
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import {
  DRAWER_TABS,
  type DrawerTabName,
  collapseDrawer,
  confirmTransit,
  pressDrawerTab,
  waitForDrawerSettled,
} from './helpers/drawer';
import { zoomOutToSector } from './helpers/mapView';
import {
  auditLayout,
  expectCleanLayout,
  expectVisibleWithoutScrolling,
} from './helpers/layoutAudit';
import {
  N1,
  PHASE_SCENARIOS,
  baseSeed,
  holdMinigameClock,
  hubSeed,
} from './helpers/phaseScenarios';

/** Wait until an element's box is identical across consecutive frames (initial render settled). */
async function settledBoxOf(page: Page, testId: string) {
  await page.waitForFunction(
    (id) =>
      new Promise<boolean>((resolve) => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (!el) return resolve(false);
        let last = JSON.stringify(el.getBoundingClientRect());
        let stable = 0;
        const step = () => {
          const now = JSON.stringify(el.getBoundingClientRect());
          stable = now === last ? stable + 1 : 0;
          last = now;
          if (stable >= 10) resolve(true);
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    testId
  );
  return boxOf(page, testId);
}

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} has no bounding box`);
  return box;
}

/** Tabs that open a panel. The install gate has no Missions (progress-only). */
function tabsShownIn(phase: string): readonly DrawerTabName[] {
  return phase === 'INSTALL_GATE' ? DRAWER_TABS.filter((tab) => tab !== 'Missions') : DRAWER_TABS;
}

test.describe('Layout audit self-test (negative controls)', () => {
  const rows = (n: number) =>
    Array.from(
      { length: n },
      (_, i) => `<button style="display:block;height:60px">Row ${i}</button>`
    ).join('');

  test('a long list inside a scroller is not "clipped" by the root past its bottom edge', async ({
    page,
  }) => {
    await page.setContent(
      `<div style="height:400px;overflow:hidden"><main style="height:200px;overflow-y:auto">${rows(12)}</main></div>`
    );
    expect(await auditLayout(page)).toEqual([]);
  });

  test('a control cut off by a non-scrollable overflow:hidden box is still reported', async ({
    page,
  }) => {
    await page.setContent(`<div style="height:100px;overflow:hidden"><div>${rows(4)}</div></div>`);
    const rules = (await auditLayout(page)).map((v) => v.rule);
    expect(rules).toContain('clipped');
  });

  const cols = (n: number) =>
    Array.from(
      { length: n },
      (_, i) => `<button style="flex:0 0 200px;height:60px">Col ${i}</button>`
    ).join('');

  test('a long row inside a horizontal scroller is not "clipped" past its right edge', async ({
    page,
  }) => {
    await page.setContent(`<div style="display:flex;overflow-x:auto;width:300px">${cols(6)}</div>`);
    expect(await auditLayout(page)).toEqual([]);
  });

  test('a control cut off sideways by a non-scrollable overflow:hidden box is still reported', async ({
    page,
  }) => {
    await page.setContent(
      `<div style="width:200px;overflow:hidden"><div style="display:flex">${cols(4)}</div></div>`
    );
    const rules = (await auditLayout(page)).map((v) => v.rule);
    expect(rules).toContain('clipped');
  });
});

test.describe('Every phase x every drawer tab: nothing clipped, covered or off-screen', () => {
  for (const { name, state, chrome, hideDrawer } of PHASE_SCENARIOS) {
    test(name, async ({ page }) => {
      await holdMinigameClock(page, name);
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      await expectCleanLayout(page, `${name} / drawer collapsed`);
      // Chromeless play and the end-game screen have no drawer to open.
      if (chrome === 'none' || hideDrawer) return;
      for (const tab of tabsShownIn(name)) {
        await pressDrawerTab(page, tab);
        await expectCleanLayout(page, `${name} / ${tab} tab open`);
        await collapseDrawer(page);
      }
    });
  }
});

test.describe('Collapsed drawer', () => {
  test('is fully on screen: every tab sits inside the drawer, which sits inside the viewport', async ({
    page,
  }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    const drawer = await boxOf(page, 'bottom-drawer');
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('no viewport');
    expect(drawer.y + drawer.height, 'drawer bottom').toBeLessThanOrEqual(viewport.height + 0.5);
    for (const tab of DRAWER_TABS) {
      const box = await page.getByRole('tab', { name: tab, exact: true }).boundingBox();
      if (!box) throw new Error(`tab ${tab} missing`);
      expect(box.y, `${tab} tab top inside drawer`).toBeGreaterThanOrEqual(drawer.y - 0.5);
      expect(box.y + box.height, `${tab} tab bottom inside drawer`).toBeLessThanOrEqual(
        drawer.y + drawer.height + 0.5
      );
    }
  });
});

test.describe('Collapsed drawer tab hitboxes (390x844 portrait)', () => {
  test('all four tab triggers keep a 44x44 touch target and fit without wrapping', async ({
    page,
  }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    expect(DRAWER_TABS).toHaveLength(4);
    for (const tab of DRAWER_TABS) {
      const box = await page.getByRole('tab', { name: tab, exact: true }).boundingBox();
      if (!box) throw new Error(`tab ${tab} missing`);
      expect(box.width, `${tab} tab width`).toBeGreaterThanOrEqual(44);
      expect(box.height, `${tab} tab height`).toBeGreaterThanOrEqual(44);
    }
    const tabTops = await Promise.all(
      DRAWER_TABS.map(async (tab) => {
        const box = await page.getByRole('tab', { name: tab, exact: true }).boundingBox();
        return box?.y ?? NaN;
      })
    );
    // One row: every trigger shares the same top edge, so none wraps to a second line.
    expect(new Set(tabTops.map((y) => Math.round(y))).size).toBe(1);
  });
});

test.describe('Drawer is an overlay: it never reflows screen content', () => {
  const docked = PHASE_SCENARIOS.filter(
    (p) => p.dock && p.name !== 'INSTALL_GATE' && !p.hideDrawer
  );
  for (const { name, state, chrome } of docked) {
    test(`${name} — dock and content stay put while the drawer opens over them`, async ({
      page,
    }) => {
      await holdMinigameClock(page, name);
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      // The HUD and Next strip mount a beat after the shell; measure only once they have.
      if (chrome !== 'none') await expect(page.getByTestId('top-hud-bar')).toBeVisible();
      const dockBefore = await settledBoxOf(page, 'screen-action-dock');
      const mainBefore = await settledBoxOf(page, 'screen-main');
      for (const tab of ['Hold', 'Missions'] as const) {
        await pressDrawerTab(page, tab);
        expect((await boxOf(page, 'bottom-drawer')).height).toBeGreaterThan(
          dockBefore.height + 100
        );
        const dockOpen = await page.getByTestId('screen-action-dock').boundingBox();
        expect(dockOpen?.y, `${name} / ${tab}: dock moved`).toBeCloseTo(dockBefore.y, 0);
        expect(dockOpen?.height, `${name} / ${tab}: dock resized`).toBeCloseTo(
          dockBefore.height,
          0
        );
        const mainOpen = await page.getByTestId('screen-main').boundingBox();
        expect(mainOpen?.height, `${name} / ${tab}: content resized`).toBeCloseTo(
          mainBefore.height,
          0
        );
        await collapseDrawer(page);
      }
    });
  }

  test('an open drawer is painted above the screen content (z-order)', async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await pressDrawerTab(page, 'Hold');
    const dock = await boxOf(page, 'screen-action-dock');
    const topmostInsideDrawer = await page.evaluate(
      ({ x, y }) =>
        document.elementFromPoint(x, y)?.closest('[data-testid="bottom-drawer"]') !== null,
      { x: dock.x + dock.width / 2, y: dock.y + dock.height / 2 }
    );
    expect(topmostInsideDrawer, 'drawer must cover the dock, not sit beside it').toBe(true);
  });
});

test.describe('Top HUD safe area (iOS notch / status bar)', () => {
  async function hudTitleTop(page: Page): Promise<number> {
    return page.getByTestId('top-hud-bar').evaluate((hud) => {
      const title = hud.querySelector('span');
      return (title ?? hud).getBoundingClientRect().top;
    });
  }

  test('has breathing room above the title even with no inset reported', async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await page.evaluate(() => document.documentElement.style.setProperty('--sat', '0px'));
    expect(await hudTitleTop(page)).toBeGreaterThanOrEqual(20);
  });

  test('clears the safe-area-inset-top an iPhone reports', async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await page.evaluate(() => document.documentElement.style.setProperty('--sat', '59px'));
    expect(await hudTitleTop(page)).toBeGreaterThanOrEqual(59);
  });

  test('viewport opts in to safe-area insets (viewport-fit=cover)', async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    const content = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(content).toContain('viewport-fit=cover');
  });
});

test.describe('Map dock route actions', () => {
  // A valid single-hop chain anchored at Sol (the engine rejects non-contiguous routes).
  const routed = baseSeed({ ...hubSeed, activeRoute: [N1] });

  test('Clear and Begin Transit are visible without scrolling', async ({ page }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await expectVisibleWithoutScrolling(
      page.getByRole('button', { name: 'Clear', exact: true }),
      'Map dock Clear'
    );
    await expectVisibleWithoutScrolling(
      page.getByRole('button', { name: 'Begin Transit', exact: true }),
      'Map dock Begin Transit'
    );
  });

  test('at deep zoom the bar is one row: a 44px Clear icon beside Begin Transit, no Set course', async ({
    page,
  }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await expect(page.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
    await expect(page.getByRole('button', { name: 'Set course', exact: true })).toHaveCount(0);
    const clear = await page.getByRole('button', { name: 'Clear', exact: true }).boundingBox();
    const begin = await page
      .getByRole('button', { name: 'Begin Transit', exact: true })
      .boundingBox();
    if (!clear || !begin) throw new Error('the deep course bar has no Clear or Begin Transit box');
    expect(clear.width, 'Clear icon width').toBeGreaterThanOrEqual(44);
    expect(clear.height, 'Clear icon height').toBeGreaterThanOrEqual(44);
    expect(Math.abs(clear.y + clear.height / 2 - (begin.y + begin.height / 2))).toBeLessThan(2);
    expect(clear.x + clear.width, 'Clear sits left of Begin Transit').toBeLessThanOrEqual(begin.x);
    const row = await boxOf(page, 'route-action-dock');
    expect(row.height, 'one row of buttons').toBeLessThan(clear.height * 1.5);
  });

  test('zoomed out, the bar is Set course, Clear and Begin Transit; Set course stores the chart and Clear empties it', async ({
    page,
  }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await zoomOutToSector(page);
    for (const name of ['Set course', 'Clear', 'Begin Transit']) {
      await expectVisibleWithoutScrolling(
        page.getByRole('button', { name, exact: true }),
        `Map dock ${name}`
      );
    }
    await page.getByRole('button', { name: 'Set course', exact: true }).click();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.getByTestId('route-action-dock')).toHaveCount(0);
  });

  test('Clear empties the chart and the whole bar goes with it, at every zoom', async ({
    page,
  }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    for (const zoomOut of [false, true]) {
      if (zoomOut) await zoomOutToSector(page);
      await expect(page.getByTestId('route-action-dock')).toHaveCount(0);
      for (const name of ['Set course', 'Clear', 'Begin Transit']) {
        await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
      }
    }
  });

  test('with nothing charted and nothing else to offer, the dock folds away and the map takes its height', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: { ...hubSeed, activeRoute: [] },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByTestId('route-action-dock')).toHaveCount(0);
    await expect(page.getByTestId('screen-action-dock')).toBeVisible();
    const deepMap = await boxOf(page, 'star-map-viewport');
    await zoomOutToSector(page);
    await expect(page.getByTestId('screen-action-dock')).toBeHidden();
    const sectorMap = await boxOf(page, 'star-map-viewport');
    expect(sectorMap.height, 'the folded dock returns its height to the map').toBeGreaterThan(
      deepMap.height
    );
  });

  test('pressing Begin Transit engages warp and closes the drawer', async ({ page }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await page.getByRole('button', { name: 'Begin Transit', exact: true }).click();
    await confirmTransit(page);
    await waitForDrawerSettled(page);
    await expect(page.getByTestId('top-hud-bar')).toContainText('Traveling');
    const drawer = await boxOf(page, 'bottom-drawer');
    const viewport = page.viewportSize();
    expect(drawer.height, 'drawer collapsed after Begin Transit').toBeLessThan(
      (viewport?.height ?? 844) / 4
    );
  });
});
