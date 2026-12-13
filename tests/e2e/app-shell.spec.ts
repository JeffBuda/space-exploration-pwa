/**
 * App-shell contract (BT-11): top chrome, constrained content region, bottom chrome.
 *
 * BT-2 proved the document never overflows or scrolls and BT-4 strengthened the
 * control-level audit, but neither pinned the three-region structure itself: a gap
 * or overlap at a region seam, a main region that cannot shrink (`min-h-0`/
 * `min-w-0` removed), or a safe-area inset landing on the wrong chrome could pass
 * both. `helpers/shellGeometry.ts` measures the regions the shell marks
 * (`data-app-chrome`, `data-ux-scroll-region`) and this spec asserts they stack
 * flush, the main region is the designated shrinkable scroller, internal scrolling
 * never moves the document or the chrome, chrome follows `--sat`/`--sab`, and a
 * viewport resize is absorbed by the main region alone. Fixture controls prove
 * each seam violation is actually detected.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { pressDrawerTab } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';
import { expectNoDocumentOverflow } from './helpers/documentGeometry';
import {
  expectShellContract,
  measureShellGeometry,
  shellGeometryViolations,
} from './helpers/shellGeometry';

/**
 * Wait until the chrome boxes stop moving across consecutive frames (the layout
 * audit's settled-box pattern): a freshly seeded page can still be on the slim
 * pre-game chrome row, and the drawer sheet animates its height for 250ms when
 * `--sab` changes — measuring either state asserts the wrong shell.
 */
async function settledShell(page: Page) {
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const snap = () => {
          const top = document.querySelector('[data-app-chrome="top"]');
          const bottom = document.querySelector('[data-app-chrome="bottom"]');
          if (!top || !bottom) return '';
          return JSON.stringify([top.getBoundingClientRect(), bottom.getBoundingClientRect()]);
        };
        let last = snap();
        let stable = 0;
        const step = () => {
          const now = snap();
          stable = now !== '' && now === last ? stable + 1 : 0;
          last = now;
          if (stable >= 10) resolve(true);
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      })
  );
  return measureShellGeometry(page);
}

async function seedHub(page: Page): Promise<void> {
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('top-hud-bar')).toBeVisible();
  await settledShell(page);
}

test.describe('Shell contract self-test (BT-11 negative controls)', () => {
  const shellFixture = (
    mutate: (overrides: { stage: string; main: string; chrome: string; mainAttrs: string }) => void
  ) => {
    const parts = {
      stage: '',
      main: 'flex:1;min-height:0;min-width:0;overflow-y:auto;overscroll-behavior-y:contain',
      chrome: 'position:absolute;left:0;right:0;bottom:0;height:60px',
      mainAttrs: 'data-ux-scroll-region="main"',
    };
    mutate(parts);
    return (
      `<main data-testid="app-shell" style="display:flex;flex-direction:column;height:100dvh;width:300px;overflow:hidden">` +
      `<header data-app-chrome="top" style="height:50px;flex-shrink:0"></header>` +
      `<div data-testid="screen-stage" style="position:relative;display:flex;flex-direction:column;flex:1;min-height:0;${parts.stage}">` +
      `<section data-testid="screen-main" ${parts.mainAttrs} style="${parts.main}"><div style="height:2000px"></div></section>` +
      `<div data-testid="drawer-dock-spacer" style="height:60px;flex-shrink:0"></div>` +
      `<div data-app-chrome="bottom" style="${parts.chrome}"></div>` +
      `</div></main>`
    );
  };

  const violationsFor = async (page: Page): Promise<string[]> =>
    shellGeometryViolations(await measureShellGeometry(page));

  test('a correctly stacked three-region shell passes', async ({ page }) => {
    await page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0">${shellFixture(() => {})}`
    );
    expect(await violationsFor(page)).toEqual([]);
  });

  test('a gap between top chrome and the stage is reported', async ({ page }) => {
    await page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0">${shellFixture(
        (p) => {
          p.stage = 'margin-top:12px';
        }
      )}`
    );
    const violations = await violationsFor(page);
    expect(violations.some((v) => v.includes('top chrome / stage seam'))).toBe(true);
  });

  test('a main region that cannot shrink or scroll is reported', async ({ page }) => {
    await page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0">${shellFixture(
        (p) => {
          p.main = 'flex:1';
        }
      )}`
    );
    const violations = await violationsFor(page);
    expect(violations.some((v) => v.includes('cannot shrink vertically'))).toBe(true);
    expect(violations.some((v) => v.includes('does not scroll vertically'))).toBe(true);
  });

  test('an unmarked main region is reported as not the designated scroller', async ({ page }) => {
    await page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0">${shellFixture(
        (p) => {
          p.mainAttrs = '';
        }
      )}`
    );
    const violations = await violationsFor(page);
    expect(violations.some((v) => v.includes('not marked data-ux-scroll-region'))).toBe(true);
  });

  test('bottom chrome floating above the shell bottom is reported', async ({ page }) => {
    await page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0">${shellFixture(
        (p) => {
          p.chrome = 'position:absolute;left:0;right:0;bottom:30px;height:60px';
        }
      )}`
    );
    const violations = await violationsFor(page);
    expect(violations.some((v) => v.includes('bottom chrome'))).toBe(true);
  });
});

test.describe('App shell three-region contract', () => {
  test('regions stack flush at the reference phone viewport, document stationary', async ({
    page,
  }) => {
    await seedHub(page);
    await expectShellContract(page, 'hub / drawer collapsed');
    await expectNoDocumentOverflow(page, 'hub / drawer collapsed');
    await expect(page.getByTestId('screen-main')).toHaveAttribute('data-ux-scroll-region', 'main');
    await expect(page.locator('[data-app-chrome="top"]')).toBeVisible();
    await expect(page.locator('[data-app-chrome="bottom"]')).toBeVisible();
  });

  test('an open drawer is bottom chrome over the stage and its panel is a marked scroller', async ({
    page,
  }) => {
    await seedHub(page);
    await pressDrawerTab(page, 'Hold');
    await expectShellContract(page, 'hub / Hold tab open', { drawerOpen: true });
    const panel = page.locator('[data-ux-scroll-region="drawer-panel"]');
    await expect(panel).toBeVisible();
    const overflowY = await panel.evaluate((el) => getComputedStyle(el).overflowY);
    expect(overflowY).toBe('auto');
  });

  test('scrolling the main region moves neither the document nor the chrome', async ({ page }) => {
    await seedHub(page);
    await page.setViewportSize({ width: 390, height: 568 });
    const before = await settledShell(page);
    const scrolled = await page.getByTestId('screen-main').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return {
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      };
    });
    expect(
      scrolled.scrollHeight,
      'main content must overflow its region at short height'
    ).toBeGreaterThan(scrolled.clientHeight);
    expect(scrolled.scrollTop, 'main region scrolled internally').toBeGreaterThan(0);
    await expectNoDocumentOverflow(page, 'after scrolling main to the bottom');
    const after = await measureShellGeometry(page);
    expect(after.topChrome, 'top chrome box unchanged by internal scroll').toEqual(
      before.topChrome
    );
    expect(after.stage, 'stage box unchanged by internal scroll').toEqual(before.stage);
    await expectShellContract(page, 'hub / main scrolled to bottom at 390x568');
  });

  test('resizing between supported heights is absorbed by the main region alone', async ({
    page,
  }) => {
    await seedHub(page);
    const at844 = await settledShell(page);
    if (!at844.main || !at844.topChrome || !at844.bottomChrome)
      throw new Error('shell regions missing at 390x844');

    for (const height of [667, 568]) {
      await page.setViewportSize({ width: 390, height });
      await page.waitForFunction((h) => window.innerHeight === h, height);
      await settledShell(page);
      const g = await expectShellContract(page, `hub / resized to 390x${height}`);
      if (!g.main || !g.topChrome || !g.bottomChrome)
        throw new Error(`shell regions missing at 390x${height}`);
      expect(g.topChrome.height, `top chrome height at ${height}px`).toBeCloseTo(
        at844.topChrome.height,
        0
      );
      expect(g.bottomChrome.height, `bottom chrome height at ${height}px`).toBeCloseTo(
        at844.bottomChrome.height,
        0
      );
      expect(g.main.height, `main absorbs the resize delta at ${height}px`).toBeCloseTo(
        at844.main.height - (844 - height),
        0
      );
      await expectNoDocumentOverflow(page, `hub / resized to 390x${height}`);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction((h) => window.innerHeight === h, 844);
    const back = await expectShellContract(page, 'hub / resized back to 390x844');
    expect(
      back.main?.height,
      'main returns to its original height with no leftover gap'
    ).toBeCloseTo(at844.main.height, 0);
  });

  test('safe-area insets land on the top and bottom chrome boundaries', async ({ page }) => {
    await seedHub(page);
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--sat', '59px');
      document.documentElement.style.setProperty('--sab', '20px');
    });
    // --sat 59px: top chrome padding clears it and the stage still starts below the
    // chrome. --sab 20px: the reserved spacer and the drawer sheet are both
    // 3.5rem + 20px tall and the sheet's own bottom padding is the inset.
    // Settled first: the sheet animates its height change over 250ms.
    await settledShell(page);
    await expectShellContract(page, 'hub / --sat=59px --sab=20px', { satPx: 59, sabPx: 20 });
    await expectNoDocumentOverflow(page, 'hub / safe areas overridden');
  });
});
