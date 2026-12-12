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
 *   - Nav tab Begin Transit / Clear are visible without scrolling
 *   - the document itself never overflows or scrolls, and the app shell fits the
 *     viewport, in every phase/tab state (BT-2; internal scrollers may scroll)
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import {
  DRAWER_TABS,
  type DrawerTabName,
  collapseDrawer,
  pressDrawerTab,
  waitForDrawerSettled,
} from './helpers/drawer';
import {
  auditLayout,
  expectCleanLayout,
  expectVisibleWithoutScrolling,
} from './helpers/layoutAudit';
import {
  documentGeometryViolations,
  expectNoDocumentOverflow,
  measureDocumentGeometry,
} from './helpers/documentGeometry';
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

/** Tabs that open a panel. The install gate has no Missions (progress-only); `Here` just closes. */
function tabsShownIn(phase: string): readonly DrawerTabName[] {
  const panels = DRAWER_TABS.filter((tab) => tab !== 'Here');
  return phase === 'INSTALL_GATE' ? panels.filter((tab) => tab !== 'Missions') : panels;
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

test.describe('Document-level invariants self-test (BT-2 negative controls)', () => {
  // Without a viewport meta, mobile emulation lays out at ~980px and oversized
  // fixtures silently fit — every fixture opts in to the real phone width.
  const pageWith = (page: Page, body: string) =>
    page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">${body}`
    );

  test('tall content inside a designated scroller does not overflow the document', async ({
    page,
  }) => {
    await pageWith(
      page,
      `<main style="height:200px;overflow-y:auto">${Array.from({ length: 12 }, (_, i) => `<p>Row ${i}</p>`).join('')}</main>`
    );
    expect(documentGeometryViolations(await measureDocumentGeometry(page))).toEqual([]);
  });

  test('content wider than the viewport is reported as horizontal document overflow', async ({
    page,
  }) => {
    await pageWith(page, `<div style="width:900px;height:50px"></div>`);
    const violations = documentGeometryViolations(await measureDocumentGeometry(page));
    expect(violations.some((v) => v.includes('horizontal document overflow'))).toBe(true);
  });

  test('content taller than the viewport is reported as vertical document overflow', async ({
    page,
  }) => {
    await pageWith(page, `<div style="height:2000px"></div>`);
    const violations = documentGeometryViolations(await measureDocumentGeometry(page));
    expect(violations.some((v) => v.includes('vertical document overflow'))).toBe(true);
  });

  test('a scrolled document is reported even when nothing overflows its scroller', async ({
    page,
  }) => {
    await pageWith(page, `<div style="height:2000px"></div>`);
    await page.evaluate(() => window.scrollTo(0, 120));
    const violations = documentGeometryViolations(await measureDocumentGeometry(page));
    expect(violations.some((v) => v.includes('document scrolled vertically'))).toBe(true);
  });

  test('an app shell larger than the viewport is reported', async ({ page }) => {
    await pageWith(
      page,
      `<div data-testid="app-shell" style="position:absolute;left:0;top:0;width:500px;height:1200px"></div>`
    );
    const violations = documentGeometryViolations(await measureDocumentGeometry(page), true);
    expect(violations.some((v) => v.includes('app shell exceeds'))).toBe(true);
  });

  test('requiring the shell reports it when absent', async ({ page }) => {
    await pageWith(page, `<p>no shell here</p>`);
    const violations = documentGeometryViolations(await measureDocumentGeometry(page), true);
    expect(violations).toContain('app shell not found (no element with the shell test id)');
  });
});

test.describe('Critical content audit self-test (BT-3 negative controls)', () => {
  // Same viewport-meta caveat as the BT-2 fixtures: phone width must be opted into.
  const pageWith = (page: Page, body: string) =>
    page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">${body}`
    );

  test('visible marked text passes', async ({ page }) => {
    await pageWith(page, `<p data-ux-critical style="width:200px;margin:0">Credits are low</p>`);
    expect(await auditLayout(page)).toEqual([]);
  });

  test('marked text cut by a non-scrollable ancestor is reported as clipped', async ({ page }) => {
    await pageWith(
      page,
      `<div style="height:30px;overflow:hidden"><p data-ux-critical style="height:60px;margin:0">Important status text that does not fit</p></div>`
    );
    const rules = (await auditLayout(page)).map((v) => v.rule);
    expect(rules).toContain('clipped');
  });

  test('marked text covered by an overlay is reported as obscured', async ({ page }) => {
    await pageWith(
      page,
      `<div style="position:relative;width:200px;height:80px"><p data-ux-critical style="margin:0">Critical notice text here</p><div style="position:absolute;inset:0;background:red"></div></div>`
    );
    const violations = await auditLayout(page);
    expect(violations.some((v) => v.rule === 'obscured')).toBe(true);
  });

  test('marked multiline text with only its top slice covered is not reported obscured', async ({
    page,
  }) => {
    await pageWith(
      page,
      `<div style="position:relative;width:200px"><p data-ux-critical style="margin:0;line-height:20px">one two three four five six seven eight nine ten eleven twelve</p><div style="position:absolute;left:0;top:0;width:200px;height:25%;background:red"></div></div>`
    );
    expect((await auditLayout(page)).filter((v) => v.rule === 'obscured')).toEqual([]);
  });

  test('truncated marked text without the intentional marker is reported', async ({ page }) => {
    await pageWith(
      page,
      `<p data-ux-critical style="width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0">A very long status message that cannot fit</p>`
    );
    const violations = await auditLayout(page);
    expect(
      violations.some(
        (v) => v.rule === 'clipped' && v.detail.includes('without data-ux-truncation')
      )
    ).toBe(true);
  });

  test('intentionally truncated marked text with a title carrying the full value passes', async ({
    page,
  }) => {
    await pageWith(
      page,
      `<p data-ux-critical data-ux-truncation="intentional" title="A very long status message that cannot fit" style="width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0">A very long status message that cannot fit</p>`
    );
    expect(await auditLayout(page)).toEqual([]);
  });

  test('intentionally truncated marked text without a full-value title is reported', async ({
    page,
  }) => {
    await pageWith(
      page,
      `<p data-ux-critical data-ux-truncation="intentional" style="width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0">A very long status message that cannot fit</p>`
    );
    const violations = await auditLayout(page);
    expect(
      violations.some((v) => v.rule === 'clipped' && v.detail.includes('no title/aria-label'))
    ).toBe(true);
  });
});

test.describe('Geometry audit strengthening (BT-4 fixtures)', () => {
  const pageWith = (page: Page, body: string) =>
    page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">${body}`
    );

  test('a collapsed critical element is reported, with its computed display', async ({ page }) => {
    await pageWith(page, `<p data-ux-critical style="margin:0;height:0;overflow:hidden">Gone</p>`);
    const violations = await auditLayout(page);
    const collapsed = violations.find((v) => v.rule === 'collapsed');
    expect(collapsed, JSON.stringify(violations)).toBeDefined();
    expect(collapsed?.detail).toContain('collapsed to');
    expect(collapsed?.detail).toContain('display:block');
  });

  test('a critical element hidden by a display:none ancestor is not reported collapsed', async ({
    page,
  }) => {
    await pageWith(
      page,
      `<div style="display:none"><p data-ux-critical>Gone but legitimately hidden</p></div>`
    );
    expect((await auditLayout(page)).filter((v) => v.rule === 'collapsed')).toEqual([]);
  });

  test('a large control covered on both sides of a free centre is reported obscured', async ({
    page,
  }) => {
    await pageWith(
      page,
      `<div style="position:relative;width:300px;height:80px">` +
        `<button style="width:300px;height:80px">Big action</button>` +
        `<div style="position:absolute;left:0;top:0;width:40%;height:80px;background:red"></div>` +
        `<div style="position:absolute;right:0;top:0;width:40%;height:80px;background:red"></div></div>`
    );
    const violations = await auditLayout(page);
    expect(
      violations.some((v) => v.rule === 'obscured' && v.detail.includes('sample points'))
    ).toBe(true);
  });

  test('a large fully visible control passes', async ({ page }) => {
    await pageWith(page, `<button style="width:300px;height:80px">Big action</button>`);
    expect(await auditLayout(page)).toEqual([]);
  });

  test('critical text under fixed chrome is reported obscured', async ({ page }) => {
    await pageWith(
      page,
      `<div style="position:relative;height:100vh">` +
        `<p data-ux-critical style="position:absolute;left:0;bottom:8px;margin:0">Status readout under the bar</p>` +
        `<div style="position:fixed;left:0;right:0;bottom:0;height:60px;background:red"></div></div>`
    );
    const violations = await auditLayout(page);
    expect(violations.some((v) => v.rule === 'obscured')).toBe(true);
  });

  test('a control below the fold inside a scroller is not reported', async ({ page }) => {
    await pageWith(
      page,
      `<div style="height:200px;overflow-y:auto"><div style="height:500px"></div><button>Below fold</button></div>`
    );
    expect(await auditLayout(page)).toEqual([]);
  });

  test('an inert background control under a modal backdrop is not reported', async ({ page }) => {
    await pageWith(
      page,
      `<div inert><button>Background action</button></div>` +
        `<div style="position:fixed;inset:0"><button>Dialog action</button></div>`
    );
    expect(await auditLayout(page)).toEqual([]);
  });

  test('clipped diagnostics name the axis and both boxes', async ({ page }) => {
    await pageWith(
      page,
      `<div style="height:30px;overflow:hidden"><p data-ux-critical style="height:60px;margin:0">Important status text that does not fit</p></div>`
    );
    const clipped = (await auditLayout(page)).find((v) => v.rule === 'clipped');
    expect(clipped?.detail).toContain('cut on the vertical axis');
    expect(clipped?.detail).toContain('box');
    expect(clipped?.detail).toContain('non-scrollable');
  });
});

test.describe('Real input hit-testing (BT-5)', () => {
  const pageWith = (page: Page, body: string) =>
    page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">${body}`
    );

  test('a real click reaches an unobstructed button and its handler runs', async ({ page }) => {
    await pageWith(
      page,
      `<button id="target" style="width:200px;height:60px" onclick="this.textContent='Clicked'">Press me</button>`
    );
    await page.getByRole('button', { name: 'Press me' }).click();
    await expect(page.getByRole('button', { name: 'Clicked' })).toBeVisible();
  });

  test('a real click on an obstructed button fails instead of passing silently', async ({
    page,
  }) => {
    await pageWith(
      page,
      `<div style="position:relative;width:300px;height:100px">` +
        `<button style="width:200px;height:60px" onclick="this.textContent='Clicked'">Covered</button>` +
        `<div style="position:absolute;inset:0;background:red"></div></div>`
    );
    await expect(
      page.getByRole('button', { name: 'Covered' }).click({ timeout: 3_000 })
    ).rejects.toThrow(/intercepts|Timeout/i);
    await expect(page.getByRole('button', { name: 'Covered' })).toBeVisible();
  });
});

test.describe('Every phase x every drawer tab: nothing clipped, covered or off-screen', () => {
  for (const { name, state } of PHASE_SCENARIOS) {
    test(name, async ({ page }) => {
      await holdMinigameClock(page, name);
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      await expectNoDocumentOverflow(page, `${name} / drawer collapsed`);
      await expectCleanLayout(page, `${name} / drawer collapsed`);
      for (const tab of tabsShownIn(name)) {
        await pressDrawerTab(page, tab);
        await expectNoDocumentOverflow(page, `${name} / ${tab} tab open`);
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
  test('all five tab triggers keep a 44x44 touch target and fit without wrapping', async ({
    page,
  }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    expect(DRAWER_TABS).toHaveLength(5);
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
  const docked = PHASE_SCENARIOS.filter((p) => p.dock && p.name !== 'INSTALL_GATE');
  for (const { name, state } of docked) {
    test(`${name} — dock and content stay put while the drawer opens over them`, async ({
      page,
    }) => {
      await holdMinigameClock(page, name);
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      const dockBefore = await settledBoxOf(page, 'screen-action-dock');
      const mainBefore = await settledBoxOf(page, 'screen-main');
      for (const tab of ['Hold', 'Map'] as const) {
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

test.describe('Nav tab route actions', () => {
  // A valid single-hop chain anchored at Sol (the engine rejects non-contiguous routes).
  const routed = baseSeed({ ...hubSeed, activeRoute: [N1] });

  test('Clear and Begin Transit are visible without scrolling', async ({ page }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await pressDrawerTab(page, 'Map');
    await expectVisibleWithoutScrolling(
      page.getByRole('button', { name: 'Clear', exact: true }),
      'Nav tab Clear'
    );
    await expectVisibleWithoutScrolling(
      page.getByRole('button', { name: 'Begin Transit', exact: true }),
      'Nav tab Begin Transit'
    );
  });

  test('Set course stores the chart and Clear empties it', async ({ page }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await pressDrawerTab(page, 'Map');
    await page.getByRole('button', { name: 'Set course', exact: true }).click();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Clear', exact: true })).toBeDisabled();
  });

  test('pressing Begin Transit engages warp and closes the drawer', async ({ page }) => {
    await seedGameRun(page, { state: routed, lastTimestampMs: Date.now() });
    await pressDrawerTab(page, 'Map');
    await page.getByRole('button', { name: 'Begin Transit', exact: true }).click();
    await waitForDrawerSettled(page);
    await expect(page.getByTestId('top-hud-bar')).toContainText('Traveling');
    const drawer = await boxOf(page, 'bottom-drawer');
    const viewport = page.viewportSize();
    expect(drawer.height, 'drawer collapsed after Begin Transit').toBeLessThan(
      (viewport?.height ?? 844) / 4
    );
  });
});
