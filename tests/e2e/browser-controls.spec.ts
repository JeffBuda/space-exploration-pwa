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
import type { GameState } from '../../src/lib/universe';
import {
  buildSeedState,
  getFirstNeighborId,
  getSafeSolBody,
  getSecondNeighborId,
  getUnsafeBody,
} from './helpers/universe';

test.use({ baseURL: 'http://localhost:4173/space-exploration-pwa/' });

const N1 = getFirstNeighborId();
const N2 = getSecondNeighborId();
const UNSAFE = getUnsafeBody();
const SAFE = getSafeSolBody();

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

function baseSeed(overrides: Partial<GameState> = {}): GameState {
  return buildSeedState({
    credits: 100,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: {},
    discoveredElementIds: [],
    endlessMode: false,
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    selectedBodyId: null,
    scannedBodyIds: [],
    miningElement: null,
    ambushTriggeredThisLeg: false,
    routeSlots: {},
    systemMenuOpen: false,
    debugConsoleOpen: false,
    ...overrides,
  });
}

const hubSeed = baseSeed({
  gamePhase: 'STAR_SYSTEM_HUB',
  activeRoute: [N1],
  routeSlots: { 'slot-1': [N2, N1] },
});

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
  const cases: ReadonlyArray<{ name: string; state: GameState; cta: string | RegExp }> = [
    { name: 'STAR_SYSTEM_HUB', state: hubSeed, cta: /Spaceport/ },
    {
      name: 'UNSAFE_RECOVERY',
      state: {
        ...hubSeed,
        gamePhase: 'UNSAFE_RECOVERY',
        currentLocationId: UNSAFE.systemId,
        selectedBodyId: UNSAFE.body.id,
        scannedBodyIds: [UNSAFE.body.id],
      },
      cta: 'Accept Tow to Spaceport',
    },
    {
      name: 'PIRATE_ENCOUNTER',
      state: {
        ...hubSeed,
        gamePhase: 'PIRATE_ENCOUNTER',
        ambushRemainingSeconds: 30,
        activeHop: { fromNodeId: N1, toNodeId: N2, remainingSeconds: 300, energyCost: 72 },
      },
      cta: 'Continue Transit',
    },
  ];

  for (const { name, state, cta } of cases) {
    test(`${name} — CTA is docked above the drawer with a 48x44 touch target`, async ({ page }) => {
      const errors = attachErrorTracking(page);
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
    await page
      .getByRole('button', { name: 'Expand drawer, Nav tab', exact: true })
      .click({ force: true });
    await page.getByRole('tab', { name: 'Game', exact: true }).click({ force: true });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export Save', exact: true }).click({ force: true });
    expect((await download).suggestedFilename()).toBe('space-idle-save.json');

    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import Save', exact: true }).click({ force: true });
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

interface PhaseScenario {
  readonly name: string;
  readonly state: GameState;
  /** Whether the phase renders an action dock. */
  readonly dock: boolean;
}

const hopN1toN2 = { fromNodeId: N1, toNodeId: N2, remainingSeconds: 300, energyCost: 72 };
const bodyFocus = { selectedBodyId: SAFE.id, scannedBodyIds: [SAFE.id] };

const PHASE_SCENARIOS: readonly PhaseScenario[] = [
  { name: 'INSTALL_GATE', state: baseSeed({ gamePhase: 'INSTALL_GATE' }), dock: true },
  { name: 'STAR_SYSTEM_HUB', state: hubSeed, dock: true },
  { name: 'SPACEPORT_WELCOME', state: baseSeed({ gamePhase: 'SPACEPORT_WELCOME' }), dock: false },
  { name: 'SPACEPORT_MARKET', state: baseSeed({ gamePhase: 'SPACEPORT_MARKET' }), dock: false },
  {
    name: 'IN_TRANSIT',
    state: { ...hubSeed, gamePhase: 'IN_TRANSIT', activeHop: hopN1toN2, currentLocationId: N1 },
    dock: true,
  },
  {
    name: 'PIRATE_ENCOUNTER',
    state: {
      ...hubSeed,
      gamePhase: 'PIRATE_ENCOUNTER',
      ambushRemainingSeconds: 30,
      activeHop: hopN1toN2,
    },
    dock: true,
  },
  {
    name: 'PIRATE_LOSS',
    state: { ...hubSeed, gamePhase: 'PIRATE_LOSS', activeHop: hopN1toN2 },
    dock: true,
  },
  {
    name: 'ORBITING_BODY',
    state: baseSeed({ gamePhase: 'ORBITING_BODY', scanRemainingSeconds: 30, ...bodyFocus }),
    dock: true,
  },
  {
    name: 'LANDING_APPROACH',
    state: baseSeed({ gamePhase: 'LANDING_APPROACH', descentRemainingSeconds: 20, ...bodyFocus }),
    dock: true,
  },
  {
    name: 'UNSAFE_RECOVERY',
    state: {
      ...hubSeed,
      gamePhase: 'UNSAFE_RECOVERY',
      currentLocationId: UNSAFE.systemId,
      selectedBodyId: UNSAFE.body.id,
      scannedBodyIds: [UNSAFE.body.id],
    },
    dock: true,
  },
  {
    name: 'LANDED_MINING',
    state: baseSeed({
      gamePhase: 'LANDED_MINING',
      miningElement: SAFE.minableElements[0] ?? null,
      ...bodyFocus,
    }),
    dock: true,
  },
  {
    name: 'CODEX_VICTORY',
    state: baseSeed({
      gamePhase: 'CODEX_VICTORY',
      discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
    }),
    dock: true,
  },
];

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
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      await expectLayoutContracts(page, name, dock);
      expectQuiet(errors, name);
    });
  }

  test('Star Map renders a >= 300x300 SVG in the expanded Nav drawer', async ({ page }) => {
    const errors = attachErrorTracking(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await page.getByRole('button', { name: 'Expand drawer, Nav tab', exact: true }).click();
    const svg = page.getByTestId('star-map-canvas').locator('svg').first();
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

  test('Debug tab: Show WIP Features is a switch that toggles aria-checked', async ({ page }) => {
    const errors = attachErrorTracking(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await page.getByRole('button', { name: 'Expand drawer, Nav tab', exact: true }).click();
    await page.getByRole('tab', { name: 'Debug', exact: true }).click();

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
    await expect(page.getByTestId('top-hud-bar')).toContainText('In Space Port');
    await expectLayoutContracts(page, 'spaceport welcome', false);

    await page.getByRole('button', { name: /Enter Spaceport Market/ }).click();
    await expect(page.getByRole('button', { name: /Leave Market/ })).toBeVisible();
    await expectLayoutContracts(page, 'spaceport market', false);

    await page.getByRole('button', { name: /Leave Market/ }).click();
    await expect(page.getByTestId('top-hud-bar')).toContainText('Star System Hub');
    await expectLayoutContracts(page, 'hub again', true);
    expectQuiet(errors, 'phase transitions');
  });
});
