import { test, expect, type Locator, type Page } from '@playwright/test';
import { ELEMENTS } from '../../src/lib/elements';
import { cycleDurationForRarity, formatDuration, getElementBySymbol } from '../../src/lib/game';
import { computeRouteSummary, type GameState } from '../../src/lib/universe';
import { acknowledgeHeldResult } from './helpers/acknowledgeResult';
import { confirmTransit } from './helpers/drawer';
import { hudNumber } from './helpers/hud';
import { playScanToWin } from './helpers/scanMinigame';
import { seedGameRun } from './helpers/seedIndexedDb';
import {
  JAMMER_ASSIST,
  JAMMER_CARRIER,
  JAMMER_RUN,
  LANDER_ASSIST,
  LANDER_RUN,
  landingAssistWins,
} from './helpers/phaseScenarios';
import {
  INITIAL_KNOWN_IDS,
  UAT_UNIVERSE,
  buildFreshDeviceState,
  buildSeedState,
  getFirstNeighborId,
  getFrontierNeighborId,
  getKnownIdsAfterScan,
  getSafeSolBody,
  getSecondNeighborId,
  getFarBody,
  knownNodeNames,
  nodeName,
} from './helpers/universe';
import { chartStar, panIntoView, zoomOutToSector } from './helpers/mapView';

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

function assertQuiet(pageErrors: string[], consoleErrors: string[], where: string): void {
  expect(pageErrors, `page JS errors during ${where}: ${pageErrors.join('; ')}`).toEqual([]);
  expect(consoleErrors, `console errors during ${where}: ${consoleErrors.join('; ')}`).toEqual([]);
}

/** The first-discovery reveal covers the screen until acknowledged; close it if it is up. */
async function dismissDiscovery(page: Page): Promise<void> {
  const keepMining = page.getByRole('button', { name: 'Keep mining' });
  if (await keepMining.isVisible()) await tap(page, keepMining);
  await expect(keepMining).toHaveCount(0);
}

// ── Tap helper: a real locator click, so hit-testing is exercised. ──
async function tap(page: Page, locator: Locator): Promise<void> {
  await locator.click();
}

// ── TopHudBar helpers (reads the live status bar, works on every screen) ──

async function topHudCredits(page: Page): Promise<number> {
  return hudNumber(page, 'hud-credits');
}

async function topHudEnergy(page: Page): Promise<number> {
  return hudNumber(page, 'hud-energy');
}

async function readPersistedCredits(page: Page): Promise<number | null> {
  return page.evaluate((): Promise<number | null> => {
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
      await clicker.click({ timeout: 1_000 });
    } catch {
      if (await until.isVisible()) return;
      continue;
    }
    // Yield to the event loop so React re-renders between taps; without this the
    // clicker goes stale once scan/mining completes mid-loop.
    await page.waitForTimeout(0);
  }
  if (!(await until.isVisible())) {
    throw new Error(`tapClickerUntil: condition not met within ${maxTaps} taps`);
  }
}

// ── Fresh run ---------------------------------------------------------------

function priceInRow(text: string | null): number {
  return Number(text?.replace(/\D/g, ''));
}

/** The first COMMON element this Spaceport lists whose ask lets us buy 2 units with the starting credits. */
async function affordableCommonRow(page: Page) {
  for (const element of ELEMENTS.filter((el) => el.rarity === 'common')) {
    const row = page.getByTestId(`trade-row-${element.symbol}`);
    if ((await row.count()) === 0) continue;
    const ask = priceInRow(
      await row
        .getByText(/^Ask \d+ CR$/)
        .first()
        .textContent()
    );
    const bid = priceInRow(
      await row
        .getByText(/^Bid \d+ CR$/)
        .first()
        .textContent()
    );
    if (ask * 2 <= 5000) return { symbol: element.symbol, name: element.name, ask, bid, row };
  }
  throw new Error('no affordable common element listed at this Spaceport');
}

async function startFreshRun(page: Page): Promise<void> {
  // The app's own starting universe (usePersistentGame's SEED), so the run matches a first launch;
  // seedGameRun only turns its tutorial off, so first-visit help does not cover the steps.
  await seedGameRun(page, { state: buildFreshDeviceState(), lastTimestampMs: Date.now() });
  await expect(page.getByRole('heading', { name: 'Fill the periodic table.' })).toBeVisible();
  await tap(page, page.getByRole('button', { name: 'Begin mission', exact: true }));
  await expect.poll(() => topHudCredits(page)).toBe(5000);
  expect(await topHudEnergy(page)).toBe(100);
}

/**
 * Land on the Sol STAR_SYSTEM_HUB inside the deterministic UAT universe. A fresh run
 * generates its own sector, so tests that look up bodies/systems by name must seed.
 */
async function seedSolHub(page: Page, overrides: Partial<GameState> = {}): Promise<void> {
  const hubSeed = buildSeedState({
    gamePhase: 'STAR_SYSTEM_HUB',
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
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('map-dock')).toBeVisible();
  expect(await topHudEnergy(page)).toBe(100);
}

// ── UAT 1 — Sol Startup & Spaceport Market Arbitrage ────────────────────────

test.describe('UAT 1 — Sol Startup & Spaceport Market Arbitrage', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('buys and sells at the market, then lists cargo and codex discovery', async ({ page }) => {
    await startFreshRun(page);

    await tap(page, page.getByRole('button', { name: /^Enter Spaceport Market/ }));
    await expect(page.getByText(/^Bid \d+ CR$/).first()).toBeVisible();
    await expect(page.getByText(/^Ask \d+ CR$/).first()).toBeVisible();

    // Each run seeds its own universe, and a Spaceport lists only some elements: buy a COMMON
    // element this port lists, read from its rendered row.
    const { symbol, name, ask, bid, row } = await affordableCommonRow(page);
    expect(ask > bid).toBe(true);
    await row.scrollIntoViewIfNeeded();
    await expect(row.getByText(`Bid ${bid} CR`, { exact: true })).toBeVisible();
    await expect(row.getByText(`Ask ${ask} CR`, { exact: true })).toBeVisible();

    // Tapping the row opens the trade sheet; Buy 1 unit twice (the sheet closes after each trade).
    const creditsBeforeBuy = await topHudCredits(page);
    expect(creditsBeforeBuy).toBe(5000);
    const buy = page.getByRole('button', { name: `Buy 1 ${name} · ${ask} CR`, exact: true });
    await tap(page, row);
    await tap(page, buy);
    await dismissDiscovery(page);
    await tap(page, row);
    await tap(page, buy);
    expect(await topHudCredits(page)).toBe(creditsBeforeBuy - 2 * ask);

    // Sell 1 unit.
    await tap(page, row);
    await tap(page, page.getByRole('radio', { name: 'Sell', exact: true }));
    const sell = page.getByRole('button', { name: `Sell 1 ${name} · ${bid} CR`, exact: true });
    await expect(sell).toBeEnabled();
    await tap(page, sell);
    expect(await topHudCredits(page)).toBe(creditsBeforeBuy - 2 * ask + bid);

    // Cargo tab: purchased element listed.
    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await page.getByRole('tab', { name: 'Hold', exact: true }).click();
    await expect(drawer.getByText(symbol, { exact: true })).toBeVisible();
    await expect(drawer.getByText('1', { exact: true })).toBeVisible();

    // Goals tab: element highlighted in the 118-element Periodic Table grid.
    await page.getByRole('tab', { name: 'Missions', exact: true }).click();
    await page.getByRole('radio', { name: 'Elements', exact: true }).click();
    const codexCell = page.getByLabel(`${name} (${symbol}), discovered`, { exact: true });
    await expect(codexCell).toBeVisible();

    await tap(page, page.locator('button[aria-label="Collapse drawer"]'));
    await tap(page, page.getByRole('button', { name: 'Back to Spaceport', exact: true }));
    await tap(page, page.getByRole('button', { name: /Undock to System Orbit/ }));
    await expect(page.getByTestId('map-dock')).toBeVisible();

    assertQuiet(pageErrors, consoleErrors, 'UAT 1');
  });
});

// ── UAT 2 — Scan, Land, Mine, Take Off ─────────────────────────────────────

test.describe('UAT 2 — Planetary Scan, Landing, Mining & Take Off', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('scans a body, lands, mines an element and takes off with solar regen restored', async ({
    page,
  }) => {
    // Scan, landing and mining chain several minigames; under a full parallel run on WebKit this
    // journey runs past the 30 s default, so it gets a longer budget of its own.
    test.setTimeout(60_000);
    const body = getSafeSolBody();
    await seedSolHub(page, { minigames: landingAssistWins(body) });
    const elementSymbol = body.minableElements[0];
    const element = getElementBySymbol(elementSymbol);
    if (!element) throw new Error(`unknown element symbol ${elementSymbol}`);
    const bodyName = body.name;
    const elementName = element.name;

    // The hub is the Star Map framed on the system (the phase does not change): pick the Safe
    // starter body on the map (its sheet opens over the map), then press its Scan button: the Orbital
    // Planet Scanr starts at once.
    const bodyOnMap = page.getByRole('button', { name: `Inspect ${bodyName}`, exact: true });
    await panIntoView(page, bodyOnMap);
    await tap(page, bodyOnMap);
    await tap(page, page.getByRole('button', { name: `Scan ${bodyName}`, exact: true }));

    // Pre-scan: Land not available.
    await expect(page.getByRole('button', { name: 'Land', exact: true })).not.toBeVisible();

    // Tap through the minigame until the planet comes into focus and the body is scanned.
    await playScanToWin(page, bodyName);
    await expect(page.getByText('Minable Elements')).toBeVisible();

    // Post-scan: minable elements, Land enabled.
    await expect(page.getByText(elementName).first()).toBeVisible();
    const approach = page.getByRole('button', { name: 'Land', exact: true });
    await expect(approach).toBeVisible();
    await expect(approach).toBeEnabled();
    await tap(page, approach);

    // Land opens the instructions; take the Flip a Quark route down (seeded to succeed)
    // → LANDED_MINING.
    const launch = page.getByRole('button', { name: 'Start Landing', exact: true });
    await expect(launch).toBeVisible();
    await tap(page, page.getByRole('button', { name: /Flip a Quark/ }));
    await acknowledgeHeldResult(page);
    await expect(page.getByText('Element to Mine')).toBeVisible();
    await expect(page.getByText('0 Energy/min while mining').first()).toBeVisible();

    // Select the element and accelerate extraction until ≥ 1 unit.
    await tap(page, page.getByRole('button', { name: elementName, exact: false }).first());
    const extractClicker = page.getByRole('button', {
      name: /Tap to accelerate/,
      exact: false,
    });
    await tapClickerUntil(page, extractClicker, page.getByText('1 in cargo'));
    await expect(page.getByText('1 in cargo')).toBeVisible();

    // Take Off → back in orbit; the mining regen penalty badge is gone (solar regen restored).
    await expect(page.getByRole('dialog', { name: 'New element discovered' })).toBeVisible();
    await dismissDiscovery(page);
    await tap(page, page.getByRole('button', { name: /Take Off \/ Leave Surface/, exact: false }));
    await expect(page.getByText('Minable Elements')).toBeVisible();
    await expect(page.getByText('0 Energy/min while mining')).toHaveCount(0);

    assertQuiet(pageErrors, consoleErrors, 'UAT 2');
  });
});

// ── UAT 3 — Mining Probe Lander away from Sol ───────────────────────────

const farLanding = getFarBody();

function farOrbitSeed(overrides: Partial<GameState> = {}): GameState {
  return buildSeedState({
    gamePhase: 'ORBITING_BODY',
    credits: 300,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: { Fe: 5 },
    discoveredElementIds: [],
    endlessMode: false,
    currentLocationId: farLanding.systemId,
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    selectedBodyId: farLanding.body.id,
    scannedBodyIds: [farLanding.body.id],
    miningElement: null,
    ambushTriggeredThisLeg: false,
    routeSlots: {},
    systemMenuOpen: false,
    debugConsoleOpen: false,
    ...overrides,
  });
}

test.describe('UAT 3 — Mining Probe Lander away from Sol', () => {
  test('3A — Land opens the instructions; a crashed flight returns to orbit, costing energy not cargo', async ({
    page,
  }) => {
    const tracked = attachErrorTracking(page);
    await seedGameRun(page, { state: farOrbitSeed(), lastTimestampMs: Date.now() });
    await tap(page, page.getByRole('button', { name: 'Land', exact: true }));

    const launch = page.getByRole('button', { name: 'Start Landing', exact: true });
    await expect(launch).toBeVisible();
    await expect(page.getByTestId('lander-telemetry')).toHaveCount(0);
    await tap(page, launch);
    await expect(page.getByTestId('lander-telemetry')).toBeVisible();

    // (launched above; never touch a thruster: the probe falls and the flight is lost.)
    // The host submits the flight at the crash and the engine holds the loss;
    // acknowledging it (no Continue tap) puts the ship straight back to orbit with the notice.
    await acknowledgeHeldResult(page, 30_000);
    await expect(page.getByText(/Probe lost\./)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Land', exact: true })).toBeVisible();
    expect(Math.round(await topHudEnergy(page))).toBeLessThanOrEqual(95);
    await expect.poll(() => topHudCredits(page)).toBe(300);
    await page.getByRole('tab', { name: 'Hold', exact: true }).click();
    await expect(page.locator('[data-testid="bottom-drawer"]').getByText('Hold Empty')).toHaveCount(
      0
    );

    assertQuiet(tracked.pageErrors, tracked.consoleErrors, 'UAT 3A');
  });

  test('3B — accepting the d100 roll resolves the landing exactly as the seeded roll says', async ({
    page,
  }) => {
    const tracked = attachErrorTracking(page);
    const state = farOrbitSeed({ gamePhase: 'MINIGAME', minigames: LANDER_RUN });
    const { roll, succeeded } = LANDER_ASSIST;
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });

    await expect(page.getByRole('button', { name: 'Start Landing', exact: true })).toBeVisible();
    await expect(page.getByText(/d100 Roll:/)).toHaveCount(0);
    await tap(page, page.getByRole('button', { name: /Flip a Quark/ }));
    await acknowledgeHeldResult(page);
    if (succeeded) {
      await expect(page.getByText('Element to Mine')).toBeVisible();
    } else {
      await expect(page.getByText(`d100 roll ${String(roll)} missed the target`)).toBeVisible();
    }

    assertQuiet(tracked.pageErrors, tracked.consoleErrors, 'UAT 3B');
  });

  test('3C — no mid-game exit: Instructions offers only Start Landing and Flip a Quark, never an abort', async ({
    page,
  }) => {
    const tracked = attachErrorTracking(page);
    const state = farOrbitSeed({ gamePhase: 'MINIGAME', minigames: LANDER_RUN });
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });

    await expect(page.getByRole('button', { name: 'Start Landing', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Flip a Quark/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abort Landing' })).toHaveCount(0);
    await tap(page, page.getByRole('button', { name: 'Start Landing', exact: true }));
    await expect(page.getByTestId('lander-telemetry')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abort Landing' })).toHaveCount(0);

    assertQuiet(tracked.pageErrors, tracked.consoleErrors, 'UAT 3C');
  });
});

// ── UAT 4 — Fog of War, Scan-to-Reveal & Known-Only Routing ────────────────

const MAP_SELECTOR = '[data-testid="star-map-canvas"]';

async function openStarMap(page: Page): Promise<Locator> {
  const map = page.locator(MAP_SELECTOR);
  await expect(map).toBeVisible();
  await zoomOutToSector(page);
  // The SVG node layer lays out (and auto-fits) asynchronously; poll until
  // at least one star node is rendered instead of sleeping a fixed interval.
  await expect.poll(async () => (await renderedStarNames(page)).length).toBeGreaterThan(0);
  return map;
}

/** Pan a star into view, tap it, and press its sheet's button to chart a hop there. */
async function chartHopTo(page: Page, name: string): Promise<void> {
  await chartStar(page, page.locator(`svg g[aria-label="${name}"]`), name);
}

/** Names of every star node currently rendered on the canvas. */
async function renderedStarNames(page: Page): Promise<string[]> {
  return page
    .locator(`${MAP_SELECTOR} svg g[role="button"]`)
    .evaluateAll((groups) =>
      groups
        .map((g) => (g.getAttribute('aria-label') ?? '').replace(' (Current Location)', ''))
        .filter((label) => !label.startsWith('Inspect '))
    );
}

/** Pairs of rendered node hitboxes whose on-screen bounding boxes overlap. */
async function overlappingHitboxPairs(page: Page): Promise<string[]> {
  return page.locator(`${MAP_SELECTOR} svg g[role="button"]`).evaluateAll((groups) => {
    const boxes = groups.map((g) => ({
      name: g.getAttribute('aria-label') ?? '',
      rect: (g.querySelector('rect') ?? g).getBoundingClientRect(),
    }));
    const overlaps: string[] = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].rect;
        const b = boxes[j].rect;
        const tolerance = 0.5; // sub-pixel rounding
        const separated =
          a.right <= b.left + tolerance ||
          b.right <= a.left + tolerance ||
          a.bottom <= b.top + tolerance ||
          b.bottom <= a.top + tolerance;
        if (!separated) overlaps.push(`${boxes[i].name} × ${boxes[j].name}`);
      }
    }
    return overlaps;
  });
}

test.describe('UAT 4 — Fog of War, Scan-to-Reveal & Known-Only Routing', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('4A — warp to a known neighbor keeps its links hidden until Scan System reveals them', async ({
    page,
  }) => {
    await seedSolHub(page);
    const target = getFrontierNeighborId();
    const targetName = nodeName(target);
    const startNames = knownNodeNames(INITIAL_KNOWN_IDS);
    const scannedNames = knownNodeNames(getKnownIdsAfterScan(target));
    const hiddenUntilScan = scannedNames.filter((name) => !startNames.includes(name));
    expect(hiddenUntilScan.length).toBeGreaterThanOrEqual(1);
    expect(hiddenUntilScan.length).toBeLessThanOrEqual(5);

    // Fog of war at start: only Sol + its 1..5 neighbors are on the map.
    const map = await openStarMap(page);
    const svg = map.getByTestId('star-map-viewport').locator('> svg');
    const box = await svg.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(300);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(300);
    expect((await renderedStarNames(page)).sort()).toEqual([...startNames].sort());
    expect(INITIAL_KNOWN_IDS.length - 1).toBeGreaterThanOrEqual(1);
    expect(INITIAL_KNOWN_IDS.length - 1).toBeLessThanOrEqual(5);
    expect(await overlappingHitboxPairs(page)).toEqual([]);

    // Plot Sol → target: tap the known neighbor, then press its sheet's Chart course.
    await chartHopTo(page, targetName);
    await expect(
      page.getByRole('button', { name: new RegExp(`^Route to ${targetName}`) })
    ).toBeVisible();

    // Begin Transit, accelerate through transit with the time-skip clicker, arrive at the HUB.
    await tap(page, page.getByRole('button', { name: 'Begin Transit', exact: true }));
    await confirmTransit(page);
    await expect(page.getByTestId('transit-info')).toBeVisible();
    await tapClickerUntil(
      page,
      page.getByRole('button', { name: /Tap to go faster/ }),
      page.getByText('Star System Hub'),
      400
    );

    // Arrival exposes ONLY the arrived system: no new nodes, and Scan System is offered
    // on the map dock.
    await expect(
      page.getByRole('button', { name: 'Scan System (5 EN)', exact: true })
    ).toBeVisible();
    const energyBeforeScan = await topHudEnergy(page);
    await expect(page.getByRole('button', { name: /^Route to / })).toHaveCount(0);
    await expect
      .poll(async () => (await renderedStarNames(page)).sort())
      .toEqual([...startNames].sort());
    for (const hidden of hiddenUntilScan) {
      await expect(page.locator(`svg g[aria-label="${hidden}"]`)).toHaveCount(0);
    }

    // Scan System (the map dock's primary button): -5 EN, the prompt disappears and
    // 1..5 new neighbors appear on the map.
    await tap(
      page,
      page
        .getByTestId('route-action-dock')
        .getByRole('button', { name: 'Scan System (5 EN)', exact: true })
    );
    await expect(page.getByRole('button', { name: /Scan System/ })).toHaveCount(0);
    const energyAfterScan = await topHudEnergy(page);
    expect(energyBeforeScan - energyAfterScan).toBeGreaterThanOrEqual(4);
    expect(energyBeforeScan - energyAfterScan).toBeLessThanOrEqual(6);
    await expect
      .poll(async () => (await renderedStarNames(page)).sort())
      .toEqual([...scannedNames].sort());
    expect(await overlappingHitboxPairs(page)).toEqual([]);
    expect(await renderedStarNames(page)).toContain(targetName);

    assertQuiet(pageErrors, consoleErrors, 'UAT 4A');
  });

  test('4B — plots a multi-hop route across scanned space, begins transit and keeps the rest of the route after arrival', async ({
    page,
  }) => {
    // Seed the player at Sol having already scanned the frontier neighbor, so its own
    // neighbors (not adjacent to Sol) are known and a 2-hop route is legal.
    const n1 = getFrontierNeighborId();
    const n2 = UAT_UNIVERSE.universeEdges
      .filter((e) => e.sourceId === n1 || e.targetId === n1)
      .map((e) => (e.sourceId === n1 ? e.targetId : e.sourceId))
      .find((id) => id !== 'sol' && !INITIAL_KNOWN_IDS.includes(id));
    if (!n2) throw new Error('frontier neighbor has no hidden neighbor');
    await seedSolHub(page, {
      revealedNodeIds: [...getKnownIdsAfterScan(n1)],
      scannedSystemIds: ['sol', n1],
    });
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

    await openStarMap(page);
    // Hop 2 continues from the end of Hop 1: tap n1 first, then n2 (never directly from Sol).
    await chartHopTo(page, n1Name);
    await chartHopTo(page, n2Name);

    // Verify contiguous route + cumulative Energy/Time summary.
    await tap(page, page.getByRole('button', { name: /^Route to / }));
    const routeSheet = page.getByRole('dialog', { name: `Route to ${n2Name}` });
    await expect(routeSheet.getByText('2 hops')).toBeVisible();
    await expect(
      routeSheet.getByText(`${summary.totalEnergyCost} EN`, { exact: true })
    ).toBeVisible();
    await expect(
      routeSheet.getByText(formatDuration(summary.totalDurationSeconds), { exact: true })
    ).toBeVisible();
    await expect(routeSheet.getByText(n1Name).first()).toBeVisible();
    await expect(routeSheet.getByText(n2Name).first()).toBeVisible();
    expect(await topHudEnergy(page)).toBe(100); // energy not spent until engage

    // Begin Transit → the same map with the countdown over it; the route sheet closes first.
    await tap(page, routeSheet.getByRole('button', { name: 'Begin Transit', exact: true }));
    await confirmTransit(page);
    await expect(page.getByTestId('transit-info')).toBeVisible();

    // Arrival at the first stop: the ship is parked there and the rest of the route is still planned.
    await tapClickerUntil(
      page,
      page.getByRole('button', { name: /Tap to go faster/ }),
      page.getByRole('button', { name: 'Begin Transit', exact: true }),
      400
    );
    await expect(page.getByTestId('top-hud-bar')).toContainText('Leg 2/2');
    await expect(
      page.getByRole('button', { name: `${n1Name} (Current Location)`, exact: true })
    ).toBeVisible();
    expect(await topHudEnergy(page)).toBeLessThan(100); // leg energy stays spent

    assertQuiet(pageErrors, consoleErrors, 'UAT 4B');
  });
});

// ── UAT 5 — Pirate Ambush: Signal Jammer ───────────────────────────────────
// The empty-hold breach (-5 EN) is covered by the engine tests in gameStateMachine.test.ts
// and the PirateLossScreen component test.

const pirateOriginId = getFirstNeighborId();
const pirateDestId = getSecondNeighborId();

const pirateSeed = buildSeedState({
  gamePhase: 'MINIGAME',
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

/** Sets a range input the way a drag does, in a form React's onChange sees. */
async function setSlider(page: Page, name: string, value: number): Promise<void> {
  await page.getByRole('slider', { name }).evaluate((el, next) => {
    const input = el as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setValue?.call(input, String(next));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test.describe('UAT 5 — Pirate Ambush: Signal Jammer', () => {
  test('5A — tuning the jammer onto the carrier beats the pirates: back in transit, energy intact', async ({
    page,
  }) => {
    const tracked = attachErrorTracking(page);
    const state = { ...pirateSeed, minigames: JAMMER_RUN };
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });

    await expect(page.getByText('Pirate Interception!')).toBeVisible();
    await page.getByRole('button', { name: 'Start Jamming', exact: true }).click();
    await expect(page.getByRole('img', { name: /green jammer flat/ })).toBeVisible();
    await expect(page.getByText('Frequency unmatched')).toBeVisible();

    await setSlider(page, 'Jammer frequency', JAMMER_CARRIER.frequencyHz);
    await expect(page.getByText('Frequency locked')).toBeVisible();
    await setSlider(page, 'Jammer amplitude', JAMMER_CARRIER.amplitudePercent);

    await acknowledgeHeldResult(page, 15_000);
    await expect(page.getByTestId('transit-info')).toBeVisible();

    expect(Math.round(await topHudEnergy(page))).toBe(50);

    assertQuiet(tracked.pageErrors, tracked.consoleErrors, 'UAT 5A');
  });

  test('5B — Flip a Quark is offered on Instructions only, never during play', async ({ page }) => {
    const tracked = attachErrorTracking(page);
    const state = { ...pirateSeed, minigames: JAMMER_RUN };
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });

    await expect(page.getByText('Pirate Interception!')).toBeVisible();
    await expect(page.getByRole('button', { name: /Flip a Quark/ })).toBeVisible();
    await page.getByRole('button', { name: 'Start Jamming', exact: true }).click();
    await expect(page.getByRole('img', { name: /green jammer flat/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Flip a Quark/ })).toHaveCount(0);
    expect(JAMMER_ASSIST.succeeded).toBeDefined();

    assertQuiet(tracked.pageErrors, tracked.consoleErrors, 'UAT 5B');
  });

  test('5C — doing nothing lets the 10s window run out and the pirates raid the hold', async ({
    page,
  }) => {
    const tracked = attachErrorTracking(page);
    const state = { ...pirateSeed, minigames: JAMMER_RUN };
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });

    await expect(page.getByText('Pirate Interception!')).toBeVisible();
    await page.getByRole('button', { name: 'Start Jamming', exact: true }).click();
    // The 10s window runs out, the host submits the loss, and the engine holds it.
    await acknowledgeHeldResult(page, 25_000);
    await expect(page.getByText('Pirate Loss')).toBeVisible({ timeout: 20_000 });

    assertQuiet(tracked.pageErrors, tracked.consoleErrors, 'UAT 5C');
  });
});

// ── UAT 6 — Offline Delta & WelcomeBackModal (> 60s wake) ──────────────────

test.describe('UAT 6 — Offline Delta Resolution & Welcome Back Modal', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(({ page }) => {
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
    const dialog = await page.getByRole('dialog', { name: 'Welcome Back!' }).boundingBox();
    const viewport = page.viewportSize();
    if (!dialog || !viewport) throw new Error('Welcome Back dialog has no geometry');
    expect(Math.abs(dialog.y + dialog.height / 2 - viewport.height / 2)).toBeLessThanOrEqual(2);
    expect(dialog.y).toBeGreaterThanOrEqual(0);
    expect(dialog.y + dialog.height).toBeLessThanOrEqual(viewport.height);
    await expect(page.getByText(/^Away for 1h( \d+s)?$/)).toBeVisible();
    await expect(
      page.getByText(`Mined ${offlineUnits.toLocaleString()} × ${element.name}`)
    ).toBeVisible();
    await expect(page.getByText('★ New')).toBeVisible();

    await tap(page, page.getByRole('button', { name: 'Resume', exact: true }));
    await expect(page.getByText('Welcome Back!')).not.toBeVisible();
    await expect(page.getByText(`${offlineUnits} in cargo`)).toBeVisible();
    // HUD energy is a live float (solar regen ticks): compare to the nearest EN.
    expect(Math.round(await topHudEnergy(page))).toBe(80);

    assertQuiet(pageErrors, consoleErrors, 'UAT 6');
  });
});

// ── UAT 7 — PWA Cache Invalidation Preserves IndexedDB ─────────────────────

test.describe('UAT 7 — PWA Cache Invalidation Preserves IndexedDB', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(({ page }) => {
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

    await expect.poll(() => topHudCredits(page)).toBe(777);

    // Open the Game drawer tab and trigger Export Save (forces a save round-trip).
    await page.getByRole('tab', { name: 'Game', exact: true }).click();
    const downloadPromise = page.waitForEvent('download');
    await tap(page, page.getByRole('button', { name: 'Export Save', exact: true }));
    await downloadPromise;

    // Reload (simulates cache invalidation) — IndexedDB must survive.
    await page.reload();
    await expect.poll(() => topHudCredits(page)).toBe(777);

    const persistedCredits = await readPersistedCredits(page);
    expect(persistedCredits).toBe(777);

    assertQuiet(pageErrors, consoleErrors, 'UAT 7');
  });

  test('web app manifest is linked, valid and its icons resolve', async ({ page, request }) => {
    await page.goto('/');
    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(manifestHref).toBe('/space-exploration-pwa/manifest.webmanifest');
    const manifestUrl = new URL(manifestHref ?? '', page.url()).toString();
    const response = await request.get(manifestUrl);
    expect(response.ok()).toBe(true);
    const manifest = (await response.json()) as {
      name: string;
      display: string;
      orientation: string;
      scope: string;
      start_url: string;
      theme_color: string;
      icons: { src: string; sizes: string; type: string; purpose?: string }[];
    };
    expect(manifest.name).toBeTruthy();
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('portrait');
    expect(manifest.scope).toBe('/space-exploration-pwa/');
    expect(manifest.start_url).toBe('/space-exploration-pwa/');
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/);
    const sizes = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose ?? 'any'}`);
    expect(sizes).toEqual(['192x192:any', '512x512:any', '512x512:maskable']);
    for (const icon of manifest.icons) {
      const iconResponse = await request.get(new URL(icon.src, manifestUrl).toString());
      expect(iconResponse.ok(), `icon ${icon.src} resolves`).toBe(true);
      expect(iconResponse.headers()['content-type']).toContain(icon.type);
    }
  });

  test('iOS home-screen tags are present and the safe-area viewport is intact', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    const meta = (name: string) => page.locator(`meta[name="${name}"]`).getAttribute('content');
    expect(await meta('apple-mobile-web-app-capable')).toBe('yes');
    expect(await meta('apple-mobile-web-app-status-bar-style')).toBe('black-translucent');
    expect(await meta('apple-mobile-web-app-title')).toBeTruthy();
    expect(await meta('theme-color')).toMatch(/^#[0-9a-f]{6}$/);
    expect(await meta('viewport')).toContain('viewport-fit=cover');
    const touchIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    const iconResponse = await request.get(new URL(touchIcon ?? '', page.url()).toString());
    expect(iconResponse.ok()).toBe(true);
    expect(iconResponse.headers()['content-type']).toContain('image/png');
  });

  test('service worker controls the page and the app shell loads offline with the save intact', async ({
    page,
    context,
  }) => {
    const offlineSeed = buildSeedState({
      gamePhase: 'SPACEPORT_WELCOME',
      credits: 4242,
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
    await seedGameRun(page, { state: offlineSeed, lastTimestampMs: Date.now() });
    await expect.poll(() => topHudCredits(page)).toBe(4242);

    // First load installs + activates the worker; a reload puts the page under its control.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true);
    const scope = await page.evaluate(
      async () => (await navigator.serviceWorker.getRegistration())?.scope
    );
    expect(scope).toBe(new URL('/space-exploration-pwa/', page.url()).toString());

    await context.setOffline(true);
    await page.reload();
    await expect.poll(() => topHudCredits(page)).toBe(4242);
    expect(await readPersistedCredits(page)).toBe(4242);

    // A cold navigation to any in-scope URL falls back to the precached shell.
    await page.goto('/space-exploration-pwa/offline-deep-link');
    await expect.poll(() => topHudCredits(page)).toBe(4242);
    await context.setOffline(false);
  });
});

test.describe('PWA legacy log upgrade', () => {
  test('loads cleanly after updating with pre-Phase-1 probe entries in persisted IndexedDB logs', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const seed = buildSeedState({
      gamePhase: 'STAR_SYSTEM_HUB',
      credits: 1337,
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
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    // Seed historical pre-Phase-1 log entries using retired `recon` / `survey` probe tier ids.
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('space_idle_logs', 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('space_idle_logs')) {
            req.result.createObjectStore('space_idle_logs');
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('open failed'));
      });
      const tx = db.transaction('space_idle_logs', 'readwrite');
      tx.objectStore('space_idle_logs').put(
        [
          {
            seq: 1,
            timestampMs: Date.now() - 120_000,
            action: { type: 'BUY_PROBE', payload: { tierId: 'recon' } },
            fromPhase: 'SPACEPORT_MARKET',
            toPhase: 'SPACEPORT_MARKET',
            stateDiff: {},
          },
          {
            seq: 2,
            timestampMs: Date.now() - 90_000,
            action: { type: 'LAUNCH_PROBE', payload: { tierId: 'survey', direction: 'NE' } },
            fromPhase: 'STAR_SYSTEM_HUB',
            toPhase: 'STAR_SYSTEM_HUB',
            stateDiff: {},
          },
          {
            seq: 3,
            timestampMs: Date.now() - 60_000,
            action: { type: 'TICK', payload: {} },
            fromPhase: 'STAR_SYSTEM_HUB',
            toPhase: 'STAR_SYSTEM_HUB',
            stateDiff: {
              latestRetiredProbeNotice: {
                prev: null,
                next: {
                  id: 'p-legacy',
                  tierId: 'recon',
                  direction: 'NE',
                  systemsRevealedCount: 2,
                  lastSystemId: 'sys-1',
                  lastSystemName: 'Kepler',
                  reason: 'dead_end',
                },
              },
            },
          },
        ],
        'ring_buffer'
      );
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('tx failed'));
      });
      db.close();
    });

    await page.reload();
    await expect.poll(() => topHudCredits(page)).toBe(1337);
    expect(pageErrors).toEqual([]);
    await expect(page.getByTestId('app-error-fallback')).toHaveCount(0);
  });
});
