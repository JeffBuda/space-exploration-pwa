/**
 * Pixel-perfect full-height contract on the iPhone 15 (393x852 logical points).
 *
 * The app shell, the html/body/#root height chain and the drawer must all reach
 * the very bottom of the iPhone 15 viewport — `bottom == 852` to subpixel
 * precision, `top == 0` — on every screen, so a dead band below the app cannot
 * regress unnoticed (Appendix A of docs/implementation-punchlist.md). Playwright
 * emulation keeps 100dvh/100lvh/innerHeight in agreement, so this pins the
 * layout chain; the iOS stale-dvh state itself is handled by the installed-app
 * `--shell-height: 100lvh` rule in index.css (which a tab never matches) plus
 * the device checklist in the punchlist (P-01).
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { openComms } from './helpers/drawer';
import { expectNoDocumentOverflow } from './helpers/layoutAudit';
import { PHASE_SCENARIOS, holdMinigameClock } from './helpers/phaseScenarios';

const IPHONE15 = { width: 393, height: 852 } as const;

test.use({ viewport: IPHONE15, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

interface FullHeightBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Runs inside the page: every box that must span the full iPhone 15 height. */
function measureFullHeight(): {
  innerWidth: number;
  innerHeight: number;
  scrollX: number;
  scrollY: number;
  html: FullHeightBox;
  body: FullHeightBox;
  root: FullHeightBox;
  shell: FullHeightBox | null;
} {
  const box = (el: Element | null): FullHeightBox | null => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  return {
    innerWidth,
    innerHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    html: box(document.documentElement) ?? { left: -1, top: -1, right: -1, bottom: -1 },
    body: box(document.body) ?? { left: -1, top: -1, right: -1, bottom: -1 },
    root: box(document.getElementById('root')) ?? { left: -1, top: -1, right: -1, bottom: -1 },
    shell: box(document.querySelector('[data-testid="app-shell"]')),
  };
}

/** Subpixel-exact: a box spans the whole 393x852 viewport, edge to edge. */
function expectExactViewport(box: FullHeightBox, label: string): void {
  expect(box.left, `${label} left`).toBeCloseTo(0, 0);
  expect(box.top, `${label} top`).toBeCloseTo(0, 0);
  expect(box.right, `${label} right`).toBeCloseTo(IPHONE15.width, 0);
  expect(box.bottom, `${label} bottom`).toBeCloseTo(IPHONE15.height, 0);
}

async function expectFullHeight(page: Page, where: string): Promise<void> {
  const m = await page.evaluate(measureFullHeight);
  expect(m.innerWidth, `${where}: innerWidth`).toBe(IPHONE15.width);
  expect(m.innerHeight, `${where}: innerHeight`).toBe(IPHONE15.height);
  expect(Math.abs(m.scrollX), `${where}: document not scrolled horizontally`).toBeLessThanOrEqual(
    1
  );
  expect(Math.abs(m.scrollY), `${where}: document not scrolled vertically`).toBeLessThanOrEqual(1);
  if (!m.shell) throw new Error(`${where}: app shell not found`);
  expectExactViewport(m.html, `${where}: <html>`);
  expectExactViewport(m.body, `${where}: <body>`);
  expectExactViewport(m.root, `${where}: #root`);
  expectExactViewport(m.shell, `${where}: app shell`);
  await expectNoDocumentOverflow(page, where);
}

const SCREEN_NAMES = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'IN_TRANSIT',
  'ORBITING_BODY',
  'LANDED_MINING',
  'END_GAME',
] as const;

test.describe('iPhone 15 (393x852): every screen renders the full height', () => {
  for (const name of SCREEN_NAMES) {
    test(`${name} fills 393x852 exactly`, async ({ page }) => {
      const scenario = PHASE_SCENARIOS.find((s) => s.name === name);
      if (!scenario) throw new Error(`unknown phase scenario ${name}`);
      await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
      await expect(page.getByTestId('app-shell')).toBeVisible();
      await expectFullHeight(page, name);
    });
  }

  test('MINIGAME instructions fill 393x852 exactly', async ({ page }) => {
    const scenario = PHASE_SCENARIOS.find((s) => s.name.startsWith('MINIGAME'));
    if (!scenario) throw new Error('no MINIGAME phase scenario');
    await holdMinigameClock(page, scenario.name);
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    await expect(page.getByTestId('app-shell')).toBeVisible();
    await expectFullHeight(page, scenario.name);
  });

  test('open drawer (StarBot) still fills 393x852 exactly, bottom on the edge', async ({
    page,
  }) => {
    const scenario = PHASE_SCENARIOS.find((s) => s.name === 'STAR_SYSTEM_HUB');
    if (!scenario) throw new Error('no STAR_SYSTEM_HUB phase scenario');
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    await expect(page.getByTestId('app-shell')).toBeVisible();
    await openComms(page, 'StarBot');
    await expect(page.getByTestId('chat-tab')).toBeVisible();
    await expectFullHeight(page, 'STAR_SYSTEM_HUB with StarBot drawer open');
    const drawer = await page.getByTestId('bottom-drawer').boundingBox();
    if (!drawer) throw new Error('bottom drawer has no bounding box');
    expect(drawer.y + drawer.height, 'drawer bottom on the iPhone 15 bottom edge').toBeCloseTo(
      IPHONE15.height,
      0
    );
  });

  test('resize away and back: shell re-fills 852, never sticks short', async ({ page }) => {
    const scenario = PHASE_SCENARIOS.find((s) => s.name === 'STAR_SYSTEM_HUB');
    if (!scenario) throw new Error('no STAR_SYSTEM_HUB phase scenario');
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    await expect(page.getByTestId('app-shell')).toBeVisible();
    await expectFullHeight(page, 'hub at 393x852');
    // A viewport that shrinks and returns (rotation settle, browser chrome
    // showing/hiding) must not leave the shell stranded below the fold.
    await page.setViewportSize({ width: 393, height: 700 });
    await page.setViewportSize(IPHONE15);
    await expect
      .poll(async () => {
        const m = await page.evaluate(measureFullHeight);
        return m.shell?.bottom ?? -1;
      })
      .toBeCloseTo(IPHONE15.height, 0);
    await expectFullHeight(page, 'hub after resize round-trip');
  });

  test('a browser tab keeps the dvh shell height; only the installed app uses lvh', async ({
    page,
  }) => {
    const scenario = PHASE_SCENARIOS.find((s) => s.name === 'STAR_SYSTEM_HUB');
    if (!scenario) throw new Error('no STAR_SYSTEM_HUB phase scenario');
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    await expect(page.getByTestId('app-shell')).toBeVisible();
    const shellHeight = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--shell-height').trim()
    );
    expect(shellHeight).toBe('100dvh');
  });

  test('html, body, #root and the shell all follow --shell-height', async ({ page }) => {
    const scenario = PHASE_SCENARIOS.find((s) => s.name === 'STAR_SYSTEM_HUB');
    if (!scenario) throw new Error('no STAR_SYSTEM_HUB phase scenario');
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    await expect(page.getByTestId('app-shell')).toBeVisible();
    // A tab never matches `display-mode: standalone`, so set the variable by hand: the
    // installed-app rule in index.css only has to change it for the whole chain to follow.
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--shell-height', '800px');
    });
    await expect
      .poll(async () => (await page.evaluate(measureFullHeight)).shell?.bottom ?? -1)
      .toBeCloseTo(800, 0);
    const m = await page.evaluate(measureFullHeight);
    expect(m.html.bottom, '<html> bottom').toBeCloseTo(800, 0);
    expect(m.body.bottom, '<body> bottom').toBeCloseTo(800, 0);
    expect(m.root.bottom, '#root bottom').toBeCloseTo(800, 0);
  });
});
