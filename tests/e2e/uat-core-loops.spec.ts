import { test, expect, type Locator, type Page } from '@playwright/test';
import { getPortMarket } from '../../src/lib/market';
import { ELEMENTS } from '../../src/lib/elements';
import { cycleDurationForRarity, formatDuration, getElementBySymbol } from '../../src/lib/game';
import { computeRouteSummary } from '../../src/lib/universe';
import { seedGameRun } from './helpers/seedIndexedDb';
import {
  UAT_UNIVERSE,
  buildChain,
  buildSeedState,
  getFirstNeighborId,
  getSafeSolBody,
  getSecondNeighborId,
  getUnsafeBody,
  nodeName,
} from './helpers/universe';

test.use({ baseURL: 'http://localhost:4173' });

// ── Guardrail: fail fast on any console/page error in every UAT test ──

function attachErrorTracking(page: Page): { pageErrors: string[]; consoleErrors: string[] } {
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

// ── Tap helper: fire a real click without Playwright's heavy actionability
// retry loop (matches the project's existing elemental-ui e2e convention). ──
async function tap(page: Page, locator: Locator): Promise<void> {
  await locator.dispatchEvent('click');
}

// ── TopHudBar helpers (reads the live status bar, works on every screen) ──

async function topHudCredits(page: Page): Promise<number> {
  const text = await page.evaluate((): string | null => {
    const label = Array.from(document.querySelectorAll('span')).find(
      (node) => node.textContent === 'Credits'
    );
    return label?.previousElementSibling?.textContent?.trim() ?? null;
  });
  return text ? Number(text) : -1;
}

async function topHudEnergy(page: Page): Promise<number> {
  const text = await page.evaluate((): string | null => {
    const label = Array.from(document.querySelectorAll('span')).find(
      (node) => node.textContent === 'EN'
    );
    return label?.previousElementSibling?.textContent?.trim() ?? null;
  });
  return text ? Number(text) : -1;
}

// ── Cadence clicker helper: tap until a condition becomes visible -----------

async function tapClickerUntil(
  page: Page,
  clicker: Locator,
  until: Locator,
  maxTaps = 200
): Promise<void> {
  for (let i = 0; i < maxTaps; i++) {
    if (await until.isVisible()) return;
    // The clicker unmounts the instant the timer completes, so it can vanish
    // between the checks and the tap: use short timeouts and treat that as done.
    try {
      if (!(await clicker.isEnabled({ timeout: 1_000 }))) return;
      await clicker.dispatchEvent('click', undefined, { timeout: 1_000 });
    } catch {
      if (await until.isVisible()) return;
      continue;
    }
    // Yield to the event loop so React re-renders between taps; without this the
    // clicker goes stale once scan/descent/mining completes mid-loop.
    await page.waitForTimeout(0);
  }
  if (!(await until.isVisible())) {
    throw new Error(`tapClickerUntil: condition not met within ${maxTaps} taps`);
  }
}

// ── Fresh run ---------------------------------------------------------------

/** Drop `space_idle_db` so the app always hydrates from a clean install gate. */
async function clearIndexedDb(page: Page): Promise<void> {
  await page.evaluate((): Promise<void> => {
    return new Promise((resolve) => {
      const request = indexedDB.deleteDatabase('space_idle_db');
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  });
}

async function startFreshRun(page: Page): Promise<void> {
  await page.goto('/');
  await clearIndexedDb(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Later', exact: true })).toBeVisible();
  await tap(page, page.getByRole('button', { name: 'Later', exact: true }));
  await expect(page.getByText('100 CR')).toBeVisible();
  expect(await topHudEnergy(page)).toBe(100);
}

async function goToHub(page: Page): Promise<void> {
  await startFreshRun(page);
  await tap(page, page.getByRole('button', { name: 'Undock to System Orbit', exact: true }));
  await expect(page.getByRole('heading', { name: 'Sol', exact: true }).first()).toBeVisible();
  expect(await topHudEnergy(page)).toBe(100);
}

// ── UAT 1 — Sol Startup & Spaceport Market Arbitrage ────────────────────────

test.describe('UAT 1 — Sol Startup & Spaceport Market Arbitrage', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('buys and sells at the market, then lists cargo and codex discovery', async ({ page }) => {
    await startFreshRun(page);

    await tap(page, page.getByRole('button', { name: 'Enter Spaceport Market', exact: true }));
    await expect(page.getByText(/^Bid \d+ CR$/)).toBeVisible();
    await expect(page.getByText(/^Ask \d+ CR$/)).toBeVisible();

    // Deterministic seeded Sol market: pick a COMMON element we can buy 2 units of.
    const market = getPortMarket('sol');
    const commonElements = ELEMENTS.filter((el) => el.rarity === 'common');
    const tradeElement =
      commonElements.find((el) => {
        const price = market.prices[el.symbol];
        return (
          price &&
          price.ask * 2 <= 100 &&
          Number.isInteger(price.bid) &&
          Number.isInteger(price.ask)
        );
      }) ?? commonElements.find((el) => el.symbol in market.prices);
    if (!tradeElement) {
      throw new Error('no purchasable common element in Sol market');
    }
    const { symbol, name, atomicNumber } = tradeElement;
    const ask = market.prices[symbol].ask;
    const bid = market.prices[symbol].bid;
    expect(ask > bid && Number.isInteger(ask) && Number.isInteger(bid)).toBe(true);

    await tap(page, page.getByRole('combobox', { name: 'Select Element', exact: true }));
    await page
      .getByRole('option', { name: new RegExp(`^${symbol} — `), exact: false })
      .first()
      .click();
    await expect(page.getByText(`Bid ${bid} CR`, { exact: true })).toBeVisible();
    await expect(page.getByText(`Ask ${ask} CR`, { exact: true })).toBeVisible();

    // Step quantity to 2 and buy.
    const creditsBeforeBuy = await topHudCredits(page);
    expect(creditsBeforeBuy).toBe(100);
    await tap(page, page.getByRole('button', { name: 'Increment', exact: true }));
    await expect(
      page.getByRole('button', { name: `Buy 2 @ ${ask} CR`, exact: true })
    ).toBeVisible();
    await tap(page, page.getByRole('button', { name: `Buy 2 @ ${ask} CR`, exact: true }));
    expect(await topHudCredits(page)).toBe(creditsBeforeBuy - 2 * ask);

    // Sell 1 unit.
    await tap(page, page.getByRole('button', { name: 'Decrement', exact: true }));
    await expect(
      page.getByRole('button', { name: `Sell 1 @ ${bid} CR`, exact: true })
    ).toBeVisible();
    await tap(page, page.getByRole('button', { name: `Sell 1 @ ${bid} CR`, exact: true }));
    expect(await topHudCredits(page)).toBe(creditsBeforeBuy - 2 * ask + bid);

    // Cargo tab: purchased element listed.
    await tap(page, page.getByRole('button', { name: 'Expand drawer, Nav tab', exact: true }));
    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await page.getByRole('tab', { name: 'Cargo', exact: true }).click();
    await expect(drawer.getByText(symbol, { exact: true })).toBeVisible();
    await expect(drawer.getByText('1', { exact: true })).toBeVisible();

    // Codex tab: element highlighted in the 118-element grid.
    await page.getByRole('tab', { name: 'Codex', exact: true }).click();
    const codexCell = page.locator(`[title="${atomicNumber}: ${name} (${symbol})"]`);
    await expect(codexCell).toBeVisible();
    await expect(codexCell).toHaveClass(/bg-success-bg/);

    await tap(page, page.locator('button[aria-label="Collapse drawer"]'));
    await tap(page, page.getByRole('button', { name: 'Leave Market', exact: true }));
    await expect(page.getByRole('heading', { name: 'Sol', exact: true }).first()).toBeVisible();

    await assertQuiet(pageErrors, consoleErrors, 'UAT 1');
  });
});

// ── UAT 2 — Scan, Land, Mine, Take Off ─────────────────────────────────────

test.describe('UAT 2 — Planetary Scan, Landing, Mining & Take Off', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test.skip('scans a Safe body, lands, mines an element and takes off with solar regen restored', async ({
    page,
  }) => {
    await goToHub(page);

    const body = getSafeSolBody();
    const elementSymbol = body.minableElements[0];
    const element = getElementBySymbol(elementSymbol);
    if (!element) throw new Error(`unknown element symbol ${elementSymbol}`);
    const bodyName = body.name;
    const elementName = element.name;

    // Select the Safe starter body → ORBITING_BODY.
    await tap(page, page.getByRole('button', { name: bodyName, exact: false }).first());
    await expect(page.getByText(bodyName).first()).toBeVisible();

    // Pre-scan: no Safe/Unsafe classification, Approach Landing not available.
    await expect(page.getByText('Safe')).not.toBeVisible();
    await expect(page.getByText('Unsafe')).not.toBeVisible();
    await expect(page.getByRole('button', { name: /Approach/, exact: false })).not.toBeVisible();

    // Accelerate the scan until it completes.
    const scanClicker = page.getByRole('button', { name: /Accelerate Scan/, exact: false });
    const scanComplete = page.getByText('Scan Complete — Resources Identified');
    await tapClickerUntil(page, scanClicker, scanComplete);
    await expect(scanComplete).toBeVisible();

    // Post-scan: Safe badge + minable elements, Approach Landing enabled.
    await expect(page.getByText('Safe')).toBeVisible();
    await expect(page.getByText(elementName).first()).toBeVisible();
    const approach = page.getByRole('button', { name: /Approach/, exact: false });
    await expect(approach).toBeVisible();
    await expect(approach).toBeEnabled();
    await tap(page, approach);

    // Descent: accelerate until touchdown on a Safe body → LANDED_MINING.
    const descentClicker = page.getByRole('button', {
      name: /Land \/ Accelerate Descent/,
      exact: false,
    });
    await tapClickerUntil(page, descentClicker, page.getByText('Touchdown'));
    await expect(page.getByText('Touchdown')).toBeVisible();
    await expect(page.getByText('Element to Mine')).toBeVisible();
    await expect(page.getByText('0 EN/m (Mining)')).toBeVisible();

    // Select the element and accelerate extraction until ≥ 1 unit.
    await tap(page, page.getByRole('button', { name: elementName, exact: false }).first());
    const extractClicker = page.getByRole('button', {
      name: /Accelerate Extraction/,
      exact: false,
    });
    await tapClickerUntil(page, extractClicker, page.getByText('1 units held'));
    await expect(page.getByText('1 units held')).toBeVisible();

    // Take Off → back in orbit, +1.0 EN/m solar regen restored.
    await tap(page, page.getByRole('button', { name: /Take Off \/ Leave Surface/, exact: false }));
    await expect(page.getByText('+1.0 EN/m')).toBeVisible();

    await assertQuiet(pageErrors, consoleErrors, 'UAT 2');
  });
});

// ── UAT 3 — Unsafe Planet Soft-Failure Recovery ────────────────────────────

test.describe('UAT 3 — Unsafe Planet Soft-Failure Recovery', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('unsafe landing wipes cargo and tows to the spaceport without a full reset', async ({
    page,
  }) => {
    const unsafe = getUnsafeBody();
    const unsafeName = unsafe.body.name;
    const unsafeSeed = buildSeedState({
      gamePhase: 'ORBITING_BODY',
      credits: 300,
      currentEnergy: 100,
      maxEnergy: 100,
      cargo: { Fe: 5 },
      discoveredElementIds: [],
      endlessMode: false,
      currentLocationId: unsafe.systemId,
      lastSpaceportSystemId: 'sol',
      activeRoute: [],
      activeHop: null,
      selectedBodyId: unsafe.body.id,
      scannedBodyIds: [unsafe.body.id],
      miningElement: null,
      ambushTriggeredThisLeg: false,
      routeSlots: {},
      systemMenuOpen: false,
      debugConsoleOpen: false,
    });
    await seedGameRun(page, { state: unsafeSeed, lastTimestampMs: Date.now() });

    // Orbited, scanned Unsafe body: classification visible, Approach enabled.
    await expect(page.getByText(unsafeName).first()).toBeVisible();
    await expect(page.getByText('Unsafe')).toBeVisible();
    await expect(page.getByRole('button', { name: /Approach/, exact: false })).toBeVisible();
    await tap(page, page.getByRole('button', { name: /Approach/, exact: false }));

    // Complete descent → UNSAFE_RECOVERY (modal, not a game-over reset).
    const descentClicker = page.getByRole('button', {
      name: /Land \/ Accelerate Descent/,
      exact: false,
    });
    await tapClickerUntil(page, descentClicker, page.getByText('Ship Destroyed'));
    await expect(page.getByText('Ship Destroyed')).toBeVisible();
    await expect(page.getByText('Total Cargo Loss — Hold Wiped')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Accept Tow to Spaceport', exact: true })
    ).toBeVisible();

    // Accept the tow → cargo wiped, back at Sol spaceport.
    await tap(page, page.getByRole('button', { name: 'Accept Tow to Spaceport', exact: true }));
    await expect(page.getByText('Sol Spaceport')).toBeVisible();
    await expect(page.getByText('300 CR')).toBeVisible();

    await tap(page, page.getByRole('button', { name: 'Expand drawer, Nav tab', exact: true }));
    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await page.getByRole('tab', { name: 'Cargo', exact: true }).click();
    await expect(drawer.getByText('Hold Empty')).toBeVisible();

    await assertQuiet(pageErrors, consoleErrors, 'UAT 3');
  });
});

// ── UAT 4 — Nav Star Map Multi-Hop, Frontier Scan, Emergency Drop ──────────

test.describe('UAT 4 — Nav Star Map Multi-Hop, Frontier Scan & Emergency Drop', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test.skip('plots a 2-hop route, charts a frontier edge, engages warp and cancels the hop', async ({
    page,
  }) => {
    await goToHub(page);

    const chain = buildChain(3); // sol → n1 → n2
    const n1 = chain[1];
    const n2 = chain[2];
    const n1Name = nodeName(n1);
    const n2Name = nodeName(n2);
    const summary = computeRouteSummary(
      UAT_UNIVERSE.universeNodes,
      UAT_UNIVERSE.universeEdges,
      'sol',
      [n1, n2],
      100
    );
    const firstLeg = summary.legs[0];
    if (!firstLeg) throw new Error('generated route has no first leg');

    // Open the Nav drawer fullscreen and open the star map overlay.
    await tap(page, page.getByRole('button', { name: 'Expand drawer, Nav tab', exact: true }));
    await tap(page, page.getByRole('button', { name: 'Open Star Map', exact: true }));
    const map = page.locator('[data-testid="star-map-canvas"]');
    await expect(map).toBeVisible();
    // Give the SVG node layer a tick to lay out the star nodes before tapping them.
    await page.waitForTimeout(500);

    // Plot sol → n1 → n2 (2 contiguous hops) via map nodes.
    // SVG node layer uses aria-label on each <g role="button">; getByRole is
    // unreliable on SVG g in Chromium.
    await tap(page, page.locator(`svg g[aria-label="${n1Name}"]`));
    await tap(page, page.locator(`svg g[aria-label="${n2Name}"]`));

    // Close the map overlay so the RouteTab itinerary becomes visible.
    await tap(page, page.getByRole('button', { name: 'Close', exact: true }));

    // Verify contiguous route + cumulative Energy/Time summary.
    await expect(page.getByText('Anchored Itinerary (2 Hops)')).toBeVisible();
    await expect(page.getByText(`${summary.totalEnergyCost} / 100 EN`)).toBeVisible();
    await expect(page.getByText(formatDuration(summary.totalDurationSeconds))).toBeVisible();
    await expect(page.getByText(n1Name).first()).toBeVisible();
    await expect(page.getByText(n2Name).first()).toBeVisible();
    expect(await topHudEnergy(page)).toBe(100); // energy not spent until engage

    // Re-open the map and chart the frontier sector edge at n1: -5 EN, reveals neighbors.
    await tap(page, page.getByRole('button', { name: 'Open Star Map', exact: true }));
    await tap(page, page.getByRole('button', { name: 'System Info', exact: true }));
    await tap(page, page.locator(`svg g[aria-label="${n1Name}"]`));
    await expect(page.getByText('Chart Sector Edge (5 EN · 2m)')).toBeVisible();
    await tap(
      page,
      page.getByRole('button', { name: 'Chart Sector Edge (5 EN · 2m)', exact: true })
    );
    expect(await topHudEnergy(page)).toBe(95);

    // Engage warp → full-viewport StarTravelScreen, bottom drawer hidden.
    await tap(page, page.getByRole('button', { name: 'Close', exact: true }).last());
    await tap(
      page,
      page.getByRole('button', { name: `Engage Hop 1 (${firstLeg.energyCost} EN)`, exact: true })
    );
    await expect(page.getByText('Warp progress')).toBeVisible();
    await expect(page.locator('[data-testid="bottom-drawer"]')).toHaveCount(0);

    // Cancel hop (emergency drop) → origin node, leg energy spent, route cleared.
    await tap(page, page.getByRole('button', { name: /Cancel Hop \(Emergency Drop\)/ }));
    await expect(page.getByRole('heading', { name: 'Sol', exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Tap any star node to auto-plot/)).toBeVisible();
    expect(await topHudEnergy(page)).toBe(100 - firstLeg.energyCost);

    await assertQuiet(pageErrors, consoleErrors, 'UAT 4');
  });
});

// ── UAT 5 — Pirate Ambush Evasion & Empty-Hold Breach ──────────────────────

const pirateOriginId = getFirstNeighborId();
const pirateDestId = getSecondNeighborId();
const pirateOriginName = nodeName(pirateOriginId);

const pirateSeed = buildSeedState({
  gamePhase: 'PIRATE_ENCOUNTER',
  credits: 100,
  currentEnergy: 50,
  maxEnergy: 100,
  cargo: {},
  discoveredElementIds: [],
  endlessMode: false,
  currentLocationId: pirateOriginId,
  lastSpaceportSystemId: pirateOriginId,
  activeRoute: [],
  activeHop: {
    fromNodeId: pirateOriginId,
    toNodeId: pirateDestId,
    remainingSeconds: 3600,
    energyCost: 72,
  },
  selectedBodyId: null,
  scannedBodyIds: [],
  miningElement: null,
  ambushTriggeredThisLeg: false,
  routeSlots: {},
  systemMenuOpen: false,
  debugConsoleOpen: false,
});

test.describe('UAT 5 — Pirate Ambush Evasion (5A) & Empty-Hold Breach (5B)', () => {
  test('5A — rapid evasion returns to transit with energy intact', async ({ page }) => {
    const tracked = attachErrorTracking(page);
    await seedGameRun(page, { state: pirateSeed, lastTimestampMs: Date.now() });

    await expect(page.getByText('Pirate Interception!')).toBeVisible();
    const panel = page.locator('[data-testid="pirate-ambush-overlay"]');
    const clicker = page.getByRole('button', { name: /Pulse Thrusters/, exact: false });
    const continueTransit = page.getByRole('button', { name: 'Continue Transit', exact: true });
    const warp = page.getByText('Warp progress');

    // Continue Transit stays locked until the evasion meter is full (the
    // locked/unlocked dock states are covered by the PirateScreenActionDock
    // component test).
    await expect(continueTransit).toBeDisabled();

    // Fill the evasion meter (Pulse Thrusters cadence clicker). The clicker
    // unmounts once the meter is full, so stop as soon as Continue Transit unlocks.
    for (let i = 0; i < 60 && (await continueTransit.isDisabled()); i++) {
      await tap(page, clicker);
    }

    // Meter full: still on the ambush screen (no loss applied), Continue Transit
    // is the only way forward and resumes the hop.
    await expect(continueTransit).toBeEnabled();
    await expect(page.getByText(/Evasion complete/)).toBeVisible();
    await expect(panel).toBeVisible();
    await tap(page, continueTransit);
    await expect(warp).toBeVisible();
    await expect(panel).not.toBeVisible();

    // Return to the hub: energy must be intact (50 EN).
    await tap(page, page.getByRole('button', { name: /Cancel Hop \(Emergency Drop\)/ }));
    await expect(page.getByText(pirateOriginName).first()).toBeVisible();
    expect(Math.round(await topHudEnergy(page))).toBe(50);

    await assertQuiet(tracked.pageErrors, tracked.consoleErrors, 'UAT 5A');
  });

  test.skip('5B — ambush expiry on an empty hold deducts the -5 EN thruster penalty', async ({
    page,
  }) => {
    const tracked = attachErrorTracking(page);
    await seedGameRun(page, { state: pirateSeed, lastTimestampMs: Date.now() });

    // Let the 30s ambush countdown expire (no evasion taps).
    await expect(page.getByText('Pirate Loss')).toBeVisible({ timeout: 35000 });
    await expect(
      page.getByText('Hold Breached — Cargo Hold Was Empty (0 Units Stolen)')
    ).toBeVisible();
    await expect(page.getByText('-5 EN Thruster Damage')).toBeVisible();
    await expect(page.getByText('Energy now: 45 / 100')).toBeVisible();

    await tap(page, page.getByRole('button', { name: 'Continue Transit', exact: true }));
    await expect(page.getByText('Warp progress')).toBeVisible();

    await tap(page, page.getByRole('button', { name: /Cancel Hop \(Emergency Drop\)/ }));
    await expect(page.getByText(pirateOriginName).first()).toBeVisible();
    expect(await topHudEnergy(page)).toBe(45);

    await assertQuiet(tracked.pageErrors, tracked.consoleErrors, 'UAT 5B');
  });
});

// ── UAT 6 — Offline Delta & WelcomeBackModal (> 60s wake) ──────────────────

test.describe('UAT 6 — Offline Delta Resolution & Welcome Back Modal', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('one-hour offline wake resolves mining + regen and shows the Welcome Back modal', async ({
    page,
  }) => {
    const body = getSafeSolBody();
    const elementSymbol = body.minableElements[0];
    const element = getElementBySymbol(elementSymbol);
    if (!element) throw new Error(`unknown element symbol ${elementSymbol}`);
    const offlineUnits = Math.floor(3600 / cycleDurationForRarity(element.rarity));

    const offlineSeed = buildSeedState({
      gamePhase: 'LANDED_MINING',
      credits: 100,
      currentEnergy: 20,
      maxEnergy: 100,
      cargo: {},
      discoveredElementIds: [],
      endlessMode: false,
      currentLocationId: 'sol',
      lastSpaceportSystemId: 'sol',
      activeRoute: [],
      activeHop: null,
      selectedBodyId: body.id,
      scannedBodyIds: [],
      miningElement: elementSymbol,
      ambushTriggeredThisLeg: false,
      routeSlots: {},
      systemMenuOpen: false,
      debugConsoleOpen: false,
    });
    await seedGameRun(page, { state: offlineSeed, lastTimestampMs: Date.now() - 3_600_000 });

    await expect(page.getByText('Welcome Back!')).toBeVisible();
    await expect(page.getByText(/^1h( \d+s)?$/)).toBeVisible();
    await expect(page.getByText(`+${offlineUnits} ${element.name} mined`)).toBeVisible();

    await tap(page, page.getByRole('button', { name: 'Resume', exact: true }));
    await expect(page.getByText('Welcome Back!')).not.toBeVisible();
    await expect(page.getByText(`${offlineUnits} units held`)).toBeVisible();
    // HUD energy is a live float (solar regen ticks): compare to the nearest EN.
    expect(Math.round(await topHudEnergy(page))).toBe(80);

    await assertQuiet(pageErrors, consoleErrors, 'UAT 6');
  });
});

// ── UAT 7 — PWA Cache Invalidation Preserves IndexedDB ─────────────────────

test.describe('UAT 7 — PWA Cache Invalidation Preserves IndexedDB', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('777 CR survives a reload after opening the Game tab and exporting a save', async ({
    page,
  }) => {
    const cacheSeed = buildSeedState({
      gamePhase: 'SPACEPORT_WELCOME',
      credits: 777,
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
    });
    await seedGameRun(page, { state: cacheSeed, lastTimestampMs: Date.now() });

    await expect(page.getByText('777 CR')).toBeVisible();

    // Open the Game drawer tab and trigger Export Save (forces a save round-trip).
    await tap(page, page.getByRole('button', { name: 'Expand drawer, Nav tab', exact: true }));
    await page.getByRole('tab', { name: 'Game', exact: true }).click();
    const downloadPromise = page.waitForEvent('download');
    await tap(page, page.getByRole('button', { name: 'Export Save', exact: true }));
    await downloadPromise;

    // Reload (simulates cache invalidation) — IndexedDB must survive.
    await page.reload();
    await expect(page.getByText('777 CR')).toBeVisible();

    const persistedCredits = await page.evaluate((): Promise<number | null> => {
      return new Promise((resolve) => {
        const request = indexedDB.open('space_idle_db', 1);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('gameState', 'readonly');
          const store = tx.objectStore('gameState');
          const getRequest = store.get('current_run');
          getRequest.onsuccess = () => {
            const run = getRequest.result as { state?: { credits?: number } } | undefined;
            resolve(run?.state?.credits ?? null);
          };
        };
      });
    });
    expect(persistedCredits).toBe(777);

    await assertQuiet(pageErrors, consoleErrors, 'UAT 7');
  });
});
