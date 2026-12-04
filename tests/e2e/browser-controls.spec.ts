/**
 * Browser-only control checks that jsdom cannot prove. Everything else about
 * screens and controls (copy, HUD titles, enabled/disabled/WIP-gated buttons,
 * per-control dispatches, the Show WIP Features toggle) lives in fast Vitest +
 * React Testing Library tests: src/App.phases.test.tsx, src/App.wipToggle.test.tsx
 * and the colocated src/components/**\/*.test.tsx.
 *
 * Here we only assert what needs a real engine:
 *  - action-dock layout: CTAs sit above the drawer tab bar with >= 48x44 targets
 *  - Export Save triggers a real file download
 *  - Import Save opens a real file chooser
 *  - Save Route persists routeSlots to IndexedDB (space_idle_db)
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import type { GameState } from '../../src/lib/universe';
import {
  buildSeedState,
  getFirstNeighborId,
  getSecondNeighborId,
  getUnsafeBody,
} from './helpers/universe';

test.use({ baseURL: 'http://localhost:4173/space-exploration-pwa/' });

const N1 = getFirstNeighborId();
const N2 = getSecondNeighborId();
const UNSAFE = getUnsafeBody();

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

async function readRouteSlots(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate<Record<string, string[]>>(async () => {
    const request = indexedDB.open('space_idle_db', 1);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const getRequest = db
      .transaction('gameState', 'readonly')
      .objectStore('gameState')
      .get('current_run');
    const result = await new Promise<
      { state?: { routeSlots?: Record<string, string[]> } } | undefined
    >((resolve) => {
      getRequest.onsuccess = () => resolve(getRequest.result);
    });
    db.close();
    return result?.state?.routeSlots ?? {};
  });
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

  test('Save Route persists the active route into IndexedDB routeSlots', async ({ page }) => {
    const errors = attachErrorTracking(page);
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    const before = JSON.stringify(await readRouteSlots(page));

    await page
      .getByRole('button', { name: 'Expand drawer, Nav tab', exact: true })
      .click({ force: true });
    await page.getByRole('button', { name: /Save Route/ }).click({ force: true });

    await expect
      .poll(async () => JSON.stringify(await readRouteSlots(page)), { timeout: 5_000 })
      .not.toBe(before);
    expectQuiet(errors, 'Save Route');
  });
});
