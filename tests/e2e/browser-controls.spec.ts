/**
 * Browser-only control checks that jsdom cannot prove. Everything else about
 * screens and controls (copy, HUD titles, enabled/disabled/WIP-gated buttons,
 * per-control dispatches, the Show WIP Features toggle) lives in fast Vitest +
 * React Testing Library tests: src/App.phases.test.tsx, src/App.wipToggle.test.tsx
 * and the colocated src/components/**\/*.test.tsx.
 *
 * Here we only assert what needs a real engine:
 *  - action-dock layout: CTAs sit above the drawer tab bar with >= 48x44 targets
 *  - layout/touch geometry contracts across every verified phase (no horizontal
 *    overflow, no dock/drawer overlap, every control >= 44x44, Star Map >= 300x300)
 *  - semantic ARIA/role checks on the dock and the Debug tab switch
 *  - zero console.error / pageerror across phase transitions
 *  - Export Save triggers a real file download
 *  - Import Save opens a real file chooser
 *
 * Deliberately NO toHaveScreenshot() pixel snapshots: geometry + ARIA only, so UI
 * can evolve without regenerating binary baselines.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { openHudMenuPanel, pressDrawerTab } from './helpers/drawer';
import type { GameState } from '../../src/lib/universe';
import {
  JAMMER_RUN,
  LANDER_RUN,
  holdMinigameClock,
  N1,
  N2,
  PHASE_SCENARIOS,
  UNSAFE,
  bodyFocus,
  baseSeed,
  hubSeed,
} from './helpers/phaseScenarios';

function attachErrorTracking(page: Page): { pageErrors: string[]; consoleErrors: string[] } {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  return { pageErrors, consoleErrors };
}

function expectQuiet(errors: { pageErrors: string[]; consoleErrors: string[] }, where: string) {
  expect(errors.pageErrors, `page JS errors during ${where}`).toEqual([]);
  expect(errors.consoleErrors, `console errors during ${where}`).toEqual([]);
}

/**
 * Assert `buttonName` renders inside the action dock, directly above the bottom
 * drawer tab bar, with a >= 48x44 touch target and zero overlap (iOS 390x844).
 */
async function expectDockedActionButton(page: Page, where: string, buttonName: string | RegExp) {
  const dock = page.locator('[data-testid="screen-action-dock"]');
  const drawer = page.locator('[data-testid="bottom-drawer"]');
  await expect(dock, `${where}: action dock missing`).toBeVisible();
  await expect(drawer, `${where}: bottom drawer missing`).toBeVisible();
  const dockBox = await dock.boundingBox();
  const drawerBox = await drawer.boundingBox();
  const button = dock.getByRole('button', { name: buttonName });
  await expect(button, `${where}: CTA missing from the dock`).toBeVisible();
  const buttonBox = await button.boundingBox();
  if (!dockBox || !drawerBox || !buttonBox) throw new Error(`${where}: missing layout box`);

  expect(dockBox.y + dockBox.height, `${where}: dock overlaps the drawer`).toBeLessThanOrEqual(
    drawerBox.y + 1
  );
  expect(buttonBox.height, `${where}: CTA height`).toBeGreaterThanOrEqual(48);
  expect(buttonBox.width, `${where}: CTA width`).toBeGreaterThanOrEqual(44);
  expect(buttonBox.y + buttonBox.height, `${where}: CTA overlaps the tab bar`).toBeLessThanOrEqual(
    drawerBox.y + 1
  );
}

test.describe('Action dock layout (iOS portrait 390x844)', () => {
  const cases: readonly { name: string; state: GameState; cta: string | RegExp }[] = [
    { name: 'STAR_SYSTEM_HUB', state: hubSeed, cta: /Spaceport/ },
    {
      name: 'MINING_PROBE_LANDER',
      state: {
        ...hubSeed,
        gamePhase: 'MINING_PROBE_LANDER',
        currentLocationId: UNSAFE.systemId,
        selectedBodyId: UNSAFE.body.id,
        scannedBodyIds: [UNSAFE.body.id],
        minigames: LANDER_RUN,
      },
      cta: /Roll d100 instead/,
    },
    {
      name: 'PIRATE_ENCOUNTER',
      state: {
        ...hubSeed,
        gamePhase: 'PIRATE_ENCOUNTER',
        minigames: JAMMER_RUN,
        activeHop: { fromNodeId: N1, toNodeId: N2, remainingSeconds: 300, energyCost: 72 },
      },
      cta: /Roll d100 instead/,
    },
  ];

  for (const { name, state, cta } of cases) {
    test(`${name} — CTA is docked above the drawer with a 48x44 touch target`, async ({ page }) => {
      const errors = attachErrorTracking(page);
      await holdMinigameClock(page, name);
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      await expectDockedActionButton(page, name, cta);
      expectQuiet(errors, name);
    });
  }
});

test.describe('Browser-only Game/Nav controls', () => {
  test('Export Save downloads a save file and Import Save opens the file chooser', async ({
    page,
  }) => {
    const errors = attachErrorTracking(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await openHudMenuPanel(page, 'Game');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export Save', exact: true }).click();
    expect((await download).suggestedFilename()).toBe('space-idle-save.json');

    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import Save', exact: true }).click();
    await chooser;
    expectQuiet(errors, 'Export/Import Save');
  });
});

// ── Layout & touch-geometry contracts (every verified phase) ─────────────────

/** Subpixel layout tolerance (CSS px) for the >= 44x44 / >= 48 height contracts. */
const PX_TOLERANCE = 0.5;
const MIN_TOUCH_PX = 44;
const MIN_DOCK_BUTTON_HEIGHT_PX = 48;
const MIN_MAP_SIDE_PX = 300;

/** Visible interactive controls whose touch hitbox is under 44x44 CSS px. */
async function undersizedControls(page: Page, minPx: number): Promise<string[]> {
  return page.evaluate((min) => {
    const selector =
      'button, a[href], input:not([type="hidden"]), select, textarea, ' +
      '[role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"]';
    const isVisible = (el: Element, rect: DOMRect): boolean => {
      const style = getComputedStyle(el);
      const hidden = el.closest('[aria-hidden="true"], [inert]') !== null;
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && !hidden;
    };
    return Array.from(document.querySelectorAll(selector)).flatMap((el) => {
      // SVG nodes expose their touch target as an inner transparent <rect>.
      const target = el instanceof SVGGElement ? (el.querySelector('rect') ?? el) : el;
      const rect = target.getBoundingClientRect();
      if (!isVisible(el, rect)) return [];
      if (rect.width >= min && rect.height >= min) return [];
      const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 40);
      return [
        `<${el.tagName.toLowerCase()}> "${label}" ${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`,
      ];
    });
  }, minPx);
}

async function expectNoHorizontalOverflow(page: Page, where: string) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${where}: horizontal viewport overflow`).toBeLessThanOrEqual(innerWidth);
}

async function expectDockAboveDrawer(page: Page, where: string) {
  const dock = page.getByTestId('screen-action-dock');
  const drawer = page.getByTestId('bottom-drawer');
  await expect(dock, `${where}: action dock missing`).toBeVisible();
  const dockBox = await dock.boundingBox();
  const drawerBox = await drawer.boundingBox();
  if (!dockBox || !drawerBox) throw new Error(`${where}: missing layout box`);
  expect(dockBox.y + dockBox.height, `${where}: dock overlaps the drawer`).toBeLessThanOrEqual(
    drawerBox.y + 1
  );
}

async function expectDockButtonsTall(page: Page, where: string) {
  const buttons = page.getByTestId('screen-action-dock').getByRole('button');
  const heights = await buttons.evaluateAll((els) =>
    els.map((el) => [el.textContent?.trim() ?? '', el.getBoundingClientRect().height] as const)
  );
  for (const [label, height] of heights) {
    expect(height + PX_TOLERANCE, `${where}: dock button "${label}" height`).toBeGreaterThanOrEqual(
      MIN_DOCK_BUTTON_HEIGHT_PX
    );
  }
}

/** All layout/touch contracts for whatever screen is currently shown. */
async function expectLayoutContracts(page: Page, where: string, hasDock: boolean) {
  await expectNoHorizontalOverflow(page, where);
  await expect(page.getByTestId('bottom-drawer'), `${where}: drawer`).toBeVisible();
  if (hasDock) {
    await expectDockAboveDrawer(page, where);
    await expectDockButtonsTall(page, where);
  }
  const small = await undersizedControls(page, MIN_TOUCH_PX - PX_TOLERANCE);
  expect(small, `${where}: controls under ${MIN_TOUCH_PX}x${MIN_TOUCH_PX}px`).toEqual([]);
}

test.describe('Layout & touch geometry contracts (iOS portrait 390x844)', () => {
  for (const { name, state, dock } of PHASE_SCENARIOS) {
    test(`${name} — no overflow, dock above drawer, every control >= 44x44`, async ({ page }) => {
      const errors = attachErrorTracking(page);
      await holdMinigameClock(page, name);
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      await expectLayoutContracts(page, name, dock);
      expectQuiet(errors, name);
    });
  }

  test('Star Map renders a >= 300x300 SVG in the expanded Nav drawer', async ({ page }) => {
    const errors = attachErrorTracking(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await pressDrawerTab(page, 'Map');
    const svg = page.getByTestId('star-map-viewport').locator('svg').first();
    await expect(svg).toBeVisible();
    const box = await svg.boundingBox();
    if (!box) throw new Error('Star Map <svg> has no bounding box');
    expect(box.width, 'Star Map width').toBeGreaterThanOrEqual(MIN_MAP_SIDE_PX);
    expect(box.height, 'Star Map height').toBeGreaterThanOrEqual(MIN_MAP_SIDE_PX);
    await expectNoHorizontalOverflow(page, 'Nav drawer expanded');
    expectQuiet(errors, 'Star Map');
  });
});

// ── Semantic accessibility (roles, names and states — no CSS selectors) ──────

test.describe('Semantic accessibility & runtime cleanliness', () => {
  test('action dock exposes its CTA as a named button (ARIA snapshot)', async ({ page }) => {
    const errors = attachErrorTracking(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    const dock = page.getByTestId('screen-action-dock');
    await expect(dock).toMatchAriaSnapshot(`- button /Spaceport/`);
    await expect(dock.getByRole('button', { name: /Spaceport/ })).toBeEnabled();
    expectQuiet(errors, 'dock ARIA');
  });

  test('Developer menu: Show WIP Features is a switch that toggles aria-checked', async ({
    page,
  }) => {
    const errors = attachErrorTracking(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await openHudMenuPanel(page, 'Developer');

    const wip = page.getByRole('switch', { name: 'Show WIP Features' });
    await expect(wip).not.toBeChecked();
    await expect(wip).toMatchAriaSnapshot(`- switch "Show WIP Features"`);
    await wip.click();
    await expect(wip).toBeChecked();
    await expect(wip).toMatchAriaSnapshot(`- switch "Show WIP Features" [checked]`);
    await wip.click();
    await expect(wip).not.toBeChecked();
    expectQuiet(errors, 'Debug tab switch');
  });

  test('phase transitions keep the geometry contracts and emit no console/page errors', async ({
    page,
  }) => {
    const errors = attachErrorTracking(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await expectLayoutContracts(page, 'hub', true);

    await page
      .getByTestId('screen-action-dock')
      .getByRole('button', { name: /Spaceport/ })
      .click();
    await expect(page.getByTestId('top-hud-bar')).toContainText('In Spaceport');
    await expectLayoutContracts(page, 'spaceport welcome', true);

    await page.getByRole('button', { name: /Enter Spaceport Market/ }).click();
    await expect(page.getByRole('button', { name: 'Back to Spaceport' })).toBeVisible();
    await expectLayoutContracts(page, 'spaceport market', true);

    // Leaving the market returns to the Spaceport welcome screen, not the system hub.
    await page.getByRole('button', { name: 'Back to Spaceport' }).click();
    await expect(page.getByTestId('top-hud-bar')).toContainText('In Spaceport');
    await page.getByRole('button', { name: /Undock to System Orbit/ }).click();
    await expect(page.getByTestId('top-hud-bar')).toContainText('Star System Hub');
    await expectLayoutContracts(page, 'hub again', true);
    expectQuiet(errors, 'phase transitions');
  });
});

// ── Regressions for manually-reported gameplay bugs (real engine + real rAF clock) ──

test.describe('Regression: landing, mining and hub navigation', () => {
  test('Landing: the descent readout counts down on its own and Land / Accelerate speeds it up', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: baseSeed({ gamePhase: 'LANDING_APPROACH', descentRemainingSeconds: 40, ...bodyFocus }),
      lastTimestampMs: Date.now(),
    });
    const readout = page.getByText(/Time to landing: \d+s/);
    const seconds = async () => Number(/(\d+)s/.exec((await readout.textContent()) ?? '')?.[1]);
    await expect(readout).toBeVisible();
    const start = await seconds();
    await expect.poll(seconds, { message: 'timer must tick without input' }).toBeLessThan(start);
    const beforeTap = await seconds();
    for (let i = 0; i < 6; i++) {
      await page.getByRole('button', { name: 'Land / Accelerate Descent' }).click();
    }
    await expect.poll(seconds).toBeLessThan(beforeTap - 3);
  });

  test('Mining: touchdown with no element chosen still extracts; Accelerate is the live primary CTA', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: baseSeed({ gamePhase: 'LANDED_MINING', miningElement: null, ...bodyFocus }),
      lastTimestampMs: Date.now(),
    });
    const accelerate = page.getByTestId('screen-action-dock').getByRole('button', {
      name: /Tap to accelerate/,
    });
    await expect(accelerate).toBeEnabled();
    const takeOff = page.getByRole('button', { name: 'Take Off / Leave Surface' });
    const [a, t] = await Promise.all([accelerate.boundingBox(), takeOff.boundingBox()]);
    expect(a?.x ?? 0, 'Accelerate sits right of Take Off (primary bottom-right)').toBeGreaterThan(
      t?.x ?? 0
    );
    const ring = page.getByRole('progressbar', { name: 'Extraction cycle' });
    const percent = async () => Number(await ring.getAttribute('aria-valuenow'));
    await expect
      .poll(percent, {
        message: 'cycle must fill without any tap',
      })
      .toBeGreaterThan(0);
  });

  test('Star System Hub: Open Star Chart slides the Map tab over the screen', async ({ page }) => {
    await seedGameRun(page, {
      state: baseSeed({ gamePhase: 'STAR_SYSTEM_HUB' }),
      lastTimestampMs: Date.now(),
    });
    await page.getByRole('button', { name: 'Open Star Chart' }).click();
    await expect(page.getByTestId('star-map-canvas')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Map', selected: true })).toBeVisible();
  });
});
