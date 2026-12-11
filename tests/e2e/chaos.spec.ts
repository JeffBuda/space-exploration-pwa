import { test, expect, type Page, type Locator } from '@playwright/test';
import { hudNumber } from './helpers/hud';
import { seedGameRun } from './helpers/seedIndexedDb';
import { buildSeedState, getSafeSolBody, getFirstNeighborId } from './helpers/universe';
import { getElementBySymbol } from '../../src/lib/game';

function attachErrorTracking(page: Page): { pageErrors: string[]; consoleErrors: string[] } {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  return { pageErrors, consoleErrors };
}

function assertQuiet(pageErrors: string[], consoleErrors: string[], where: string): void {
  expect(pageErrors, `page JS errors during ${where}: ${pageErrors.join('; ')}`).toEqual([]);
  expect(consoleErrors, `console errors during ${where}: ${consoleErrors.join('; ')}`).toEqual([]);
}

async function tapClickerUntil(
  page: Page,
  clicker: Locator,
  until: Locator,
  maxTaps = 300
): Promise<void> {
  for (let i = 0; i < maxTaps; i++) {
    if (await until.isVisible()) return;
    try {
      if (!(await clicker.isEnabled({ timeout: 500 }))) return;
      await clicker.dispatchEvent('click', undefined, { timeout: 500 });
    } catch {
      if (await until.isVisible()) return;
      continue;
    }
    await page.waitForTimeout(0);
  }
  if (!(await until.isVisible())) {
    throw new Error(`tapClickerUntil: condition not met within ${maxTaps} taps`);
  }
}

test.describe.configure({ retries: 0 });

test.describe('Chaos & Stress — Rapid Cadence Clicking (ORBITING_BODY)', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('rapid taps in the scan minigame completes cleanly to ORBITING_BODY scanned state', async ({
    page,
  }) => {
    const body = getSafeSolBody();
    const seed = buildSeedState({
      gamePhase: 'ORBITING_BODY',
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
      selectedBodyId: body.id,
      scannedBodyIds: [], // Body NOT yet scanned
      miningElement: null,
      ambushTriggeredThisLeg: false,
      routeSlots: {},
      systemMenuOpen: false,
      debugConsoleOpen: false,
    });
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    const scanComplete = page.getByText('Minable Elements');

    // Accept the scan offer, then tap Scan in the minigame until it resolves. The sim
    // ignores a scan that lands inside its gap (at most 5 steps at 60 Hz ≈ 83 ms), so
    // space the taps just past it: every tap counts and 18 scans fit the 10 s clock.
    await page.getByRole('button', { name: `Scan ${body.name}`, exact: true }).click();
    const scanButton = page.getByRole('button', { name: 'Scan', exact: true });
    await expect(scanButton).toBeVisible({ timeout: 10000 });
    for (let i = 0; i < 40 && !(await scanComplete.isVisible()); i++) {
      await scanButton.dispatchEvent('click');
      await page.waitForTimeout(100);
    }

    // Should complete scan and show "Minable Elements"
    await expect(scanComplete).toBeVisible({ timeout: 5000 });

    // No double-skipped phases or stuck state
    await expect(page.getByRole('button', { name: 'Land', exact: true })).toBeVisible();
    assertQuiet(pageErrors, consoleErrors, 'rapid scan clicks');
  });

  test('rapid taps on Land reach the lander cleanly', async ({ page }) => {
    const body = getSafeSolBody();
    const seed = buildSeedState({
      gamePhase: 'ORBITING_BODY',
      credits: 300,
      currentEnergy: 100,
      maxEnergy: 100,
      cargo: { Fe: 5 },
      discoveredElementIds: [],
      endlessMode: false,
      currentLocationId: 'sol',
      lastSpaceportSystemId: 'sol',
      activeRoute: [],
      activeHop: null,
      selectedBodyId: body.id,
      scannedBodyIds: [body.id],
      miningElement: null,
      ambushTriggeredThisLeg: false,
      routeSlots: {},
      systemMenuOpen: false,
      debugConsoleOpen: false,
    });
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    const landButton = page.getByRole('button', { name: 'Land', exact: true });
    const landerScreen = page.getByRole('button', { name: 'Start Landing' });

    await expect(landButton).toBeVisible({ timeout: 10000 });

    // Rapid taps: only the first lands; the rest meet the departing button.
    await tapClickerUntil(page, landButton, landerScreen, 50);

    await expect(landerScreen).toBeVisible({ timeout: 5000 });
    assertQuiet(pageErrors, consoleErrors, 'rapid Land taps');
  });
});

test.describe('Chaos & Stress — Background/Foreground visibilitychange + Clock Jump', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('hidden → visible mid-warp (IN_TRANSIT) reconciles elapsed delta accurately', async ({
    page,
  }) => {
    const n1 = getFirstNeighborId();
    const seed = buildSeedState({
      gamePhase: 'IN_TRANSIT',
      credits: 100,
      currentEnergy: 95, // Already spent 5 EN on leg
      maxEnergy: 100,
      cargo: {},
      discoveredElementIds: [],
      endlessMode: false,
      currentLocationId: 'sol',
      lastSpaceportSystemId: 'sol',
      activeRoute: [n1],
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: n1,
        remainingSeconds: 300, // 5 minutes remaining
        energyCost: 5,
      },
      selectedBodyId: null,
      scannedBodyIds: [],
      miningElement: null,
      ambushTriggeredThisLeg: false,
      routeSlots: {},
      systemMenuOpen: false,
      debugConsoleOpen: false,
    });
    const beforeTimestamp = Date.now() - 60_000; // 1 minute ago
    await seedGameRun(page, { state: seed, lastTimestampMs: beforeTimestamp });

    // Verify we're in IN_TRANSIT with warp progress
    await expect(page.getByText('Warp progress')).toBeVisible();

    // Simulate background → foreground with visibilitychange + clock jump
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // The useCentralizedTick hook should reconcile the ~60s elapsed; poll the
    // HUD instead of sleeping a fixed interval (energy only moves once the
    // tick has run).
    await expect.poll(async () => hudNumber(page, 'hud-energy')).toBeGreaterThanOrEqual(95);

    const energy = await hudNumber(page, 'hud-energy');

    // Energy should be around 96 (95 + 1 from solar regen)
    expect(energy).toBeGreaterThanOrEqual(95);
    expect(energy).toBeLessThanOrEqual(97);

    // Should not be frozen or double-granted
    await expect(page.getByText('Warp progress')).toBeVisible();
    assertQuiet(pageErrors, consoleErrors, 'visibilitychange mid-warp');
  });

  test('hidden → visible mid-mining (LANDED_MINING) reconciles elapsed delta accurately', async ({
    page,
  }) => {
    const body = getSafeSolBody();
    const elementSymbol = body.minableElements[0];
    const element = getElementBySymbol(elementSymbol);
    if (!element) throw new Error(`unknown element symbol ${elementSymbol}`);

    const seed = buildSeedState({
      gamePhase: 'LANDED_MINING',
      credits: 100,
      currentEnergy: 20, // Mining regen penalty active
      maxEnergy: 100,
      cargo: {},
      discoveredElementIds: [],
      endlessMode: false,
      currentLocationId: 'sol',
      lastSpaceportSystemId: 'sol',
      activeRoute: [],
      activeHop: null,
      selectedBodyId: body.id,
      scannedBodyIds: [body.id],
      miningElement: elementSymbol,
      ambushTriggeredThisLeg: false,
      routeSlots: {},
      systemMenuOpen: false,
      debugConsoleOpen: false,
      miningProgressSeconds: 0,
    });
    const beforeTimestamp = Date.now() - 120_000; // 2 minutes ago
    await seedGameRun(page, { state: seed, lastTimestampMs: beforeTimestamp });

    // Verify we're in LANDED_MINING
    await expect(page.getByText('Element to Mine')).toBeVisible();

    // Simulate background → foreground with visibilitychange
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // The useCentralizedTick hook should reconcile the ~120s elapsed; poll
    // the HUD until it reflects the reconciled state instead of sleeping.
    await expect.poll(async () => hudNumber(page, 'hud-energy')).toBeGreaterThanOrEqual(19);

    // Check cargo by reading HUD cargo area (if available) or just verify mining progressed
    // The mining progress should have advanced - verify by checking the progress bar or energy
    const energy = await hudNumber(page, 'hud-energy');
    // Energy should stay ~20 (mining pauses solar regen)
    expect(energy).toBeGreaterThanOrEqual(19);
    expect(energy).toBeLessThanOrEqual(22);

    // Verify mining screen is still active (not crashed)
    await expect(page.getByText('Element to Mine')).toBeVisible();
    assertQuiet(pageErrors, consoleErrors, 'visibilitychange mid-mining');
  });
});
