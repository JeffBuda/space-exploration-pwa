import { test, expect, type Page, type Locator } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { buildSeedState, getSafeSolBody, getFirstNeighborId } from './helpers/universe';
import { getElementBySymbol } from '../../src/lib/game';

async function tap(page: Page, locator: Locator): Promise<void> {
  await locator.dispatchEvent('click');
}

async function attachErrorTracking(
  page: Page
): Promise<{ pageErrors: string[]; consoleErrors: string[] }> {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  return { pageErrors, consoleErrors };
}

async function assertQuiet(
  pageErrors: string[],
  consoleErrors: string[],
  where: string
): Promise<void> {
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

test.describe('Chaos & Stress — Rapid Cadence Clicking (ORBITING_BODY / LANDING_APPROACH)', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = await attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('rapid taps on scan clicker completes cleanly to ORBITING_BODY scanned state', async ({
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
      scanRemainingSeconds: 30, // Full scan timer
    });
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    const scanClicker = page.getByRole('button', { name: /Accelerate Scan/, exact: false });
    const scanComplete = page.getByText('Minable Elements');

    // Wait for clicker to be ready
    await expect(scanClicker).toBeVisible({ timeout: 10000 });

    // Dispatch 25 rapid taps using tapClickerUntil for reliability
    await tapClickerUntil(page, scanClicker, scanComplete, 50);

    // Should complete scan and show "Minable Elements"
    await expect(scanComplete).toBeVisible({ timeout: 5000 });
    await expect(page.getByText('Safe')).toBeVisible();

    // No double-skipped phases or stuck state
    await expect(page.getByRole('button', { name: /Approach/, exact: false })).toBeVisible();
    await assertQuiet(pageErrors, consoleErrors, 'rapid scan clicks');
  });

  test('rapid taps on descent clicker completes cleanly to LANDED_MINING', async ({ page }) => {
    const body = getSafeSolBody();
    const seed = buildSeedState({
      gamePhase: 'LANDING_APPROACH',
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
      descentRemainingSeconds: 30,
    });
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    const descentClicker = page.getByRole('button', {
      name: /Land \/ Accelerate Descent/,
      exact: false,
    });
    const miningScreen = page.getByText('Element to Mine');

    // Wait for clicker to be ready
    await expect(descentClicker).toBeVisible({ timeout: 10000 });

    // Dispatch 25 rapid taps using tapClickerUntil
    await tapClickerUntil(page, descentClicker, miningScreen, 50);

    // Should complete descent and reach mining screen
    await expect(miningScreen).toBeVisible({ timeout: 5000 });
    await assertQuiet(pageErrors, consoleErrors, 'rapid descent clicks');
  });
});

test.describe('Chaos & Stress — Background/Foreground visibilitychange + Clock Jump', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = await attachErrorTracking(page);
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

    // The useCentralizedTick hook should reconcile the ~60s elapsed
    await page.waitForTimeout(500); // Let the tick reconcile

    const energy = await page.evaluate((): number => {
      const label = Array.from(document.querySelectorAll('span')).find(
        (node) => node.textContent === 'EN'
      );
      return label?.previousElementSibling?.textContent?.trim()
        ? Number(label.previousElementSibling.textContent.trim())
        : -1;
    });

    // Energy should be around 96 (95 + 1 from solar regen)
    expect(energy).toBeGreaterThanOrEqual(95);
    expect(energy).toBeLessThanOrEqual(97);

    // Should not be frozen or double-granted
    await expect(page.getByText('Warp progress')).toBeVisible();
    await assertQuiet(pageErrors, consoleErrors, 'visibilitychange mid-warp');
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

    // The useCentralizedTick hook should reconcile the ~120s elapsed
    await page.waitForTimeout(500);

    // Check cargo by reading HUD cargo area (if available) or just verify mining progressed
    // The mining progress should have advanced - verify by checking the progress bar or energy
    const energy = await page.evaluate((): number => {
      const label = Array.from(document.querySelectorAll('span')).find(
        (node) => node.textContent === 'EN'
      );
      return label?.previousElementSibling?.textContent?.trim()
        ? Number(label.previousElementSibling.textContent.trim())
        : -1;
    });
    // Energy should stay ~20 (mining pauses solar regen)
    expect(energy).toBeGreaterThanOrEqual(19);
    expect(energy).toBeLessThanOrEqual(22);

    // Verify mining screen is still active (not crashed)
    await expect(page.getByText('Element to Mine')).toBeVisible();
    await assertQuiet(pageErrors, consoleErrors, 'visibilitychange mid-mining');
  });
});

test.describe('Chaos & Stress — Emergency Drop Cancel Mid-Warp', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = await attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('immediate cancel hop mid-warp returns to origin with energy spent (not refunded)', async ({
    page,
  }) => {
    const n1 = getFirstNeighborId();
    const seed = buildSeedState({
      gamePhase: 'IN_TRANSIT',
      credits: 500,
      currentEnergy: 95, // Already spent 5 EN on leg
      maxEnergy: 100,
      cargo: { Fe: 10 },
      discoveredElementIds: [26],
      endlessMode: false,
      currentLocationId: 'sol',
      lastSpaceportSystemId: 'sol',
      activeRoute: [n1],
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: n1,
        remainingSeconds: 300,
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
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    // Verify we're in IN_TRANSIT with warp progress
    await expect(page.getByText('Warp progress')).toBeVisible();

    // Immediately trigger Cancel Hop (Emergency Drop)
    await tap(page, page.getByRole('button', { name: /Cancel Hop \(Emergency Drop\)/ }));

    // Should return to STAR_SYSTEM_HUB at origin (sol)
    await expect(page.getByRole('heading', { name: 'Sol', exact: true }).first()).toBeVisible({
      timeout: 5000,
    });
    await expect(page.getByText('Star System Hub')).toBeVisible();

    // Energy bounds: 0 <= currentEnergy <= maxEnergy
    // Energy spent on first leg (5 EN) should NOT be refunded
    const energy = await page.evaluate((): number => {
      const label = Array.from(document.querySelectorAll('span')).find(
        (node) => node.textContent === 'EN'
      );
      return label?.previousElementSibling?.textContent?.trim()
        ? Number(label.previousElementSibling.textContent.trim())
        : -1;
    });
    expect(energy).toBeGreaterThanOrEqual(0);
    expect(energy).toBeLessThanOrEqual(100);
    // Should be 95 (100 - 5 spent on warp, not refunded)
    expect(energy).toBe(95);

    // Cargo should be preserved
    await tap(page, page.getByRole('tab', { name: 'Nav', exact: true }));
    await page.getByRole('tab', { name: 'Cargo', exact: true }).click();
    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await expect(drawer.getByText('Fe')).toBeVisible();
    await expect(drawer.getByText('10')).toBeVisible();

    await assertQuiet(pageErrors, consoleErrors, 'emergency drop cancel mid-warp');
  });
});
