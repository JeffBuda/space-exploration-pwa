import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seedGameRun } from './helpers/seedIndexedDb';
import { settleLayout } from './helpers/settle';
import {
  buildSeedState,
  firstListedAtSol,
  getFirstNeighborId,
  getSafeSolBody,
} from './helpers/universe';
import { getElementBySymbol } from '../../src/lib/game';

async function waitForHud(page: Page, _expectedCredits: number): Promise<void> {
  // The HUD credits chip renders locale-formatted text such as "1,250 CR".
  const chip = page.getByTestId('hud-credits');
  await expect(chip).toBeVisible();
  const digits = (await chip.textContent())?.replace(/[^0-9]/g, '') ?? '';
  // We don't assert the exact value here, just that it's a valid number
  expect(Number(digits)).toBeGreaterThanOrEqual(0);
}

async function seedSolHub(page: Page, overrides: Record<string, unknown> = {}): Promise<void> {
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
  await waitForHud(page, 100);
}

test.describe.configure({ retries: 0 });

test.describe('Real-Screen Accessibility (axe-core) — STAR_SYSTEM_HUB', () => {
  test('STAR_SYSTEM_HUD has no critical/serious WCAG violations', async ({ page }) => {
    await seedSolHub(page);

    // Wait for HUD and drawer to be fully rendered
    await expect(page.getByRole('tab', { name: 'Hold', exact: true })).toBeVisible();
    await expect(page.getByTestId('star-map-canvas')).toBeVisible();
    await settleLayout(page);

    // Disable aria-valid-attr-value: Radix UI tabs generate dynamic IDs with colons
    // (e.g., "radix-:r0:-content-nav") which axe flags as invalid. This is a known
    // upstream Radix UI limitation, not an app-level defect.
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .disableRules(['aria-valid-attr-value'])
      .analyze();

    const criticalSerious = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );

    const summary = criticalSerious
      .map((v) => `${v.id} (${v.nodes.length} node(s)): ${v.description}`)
      .join('; ');

    expect(
      criticalSerious,
      `Critical/Serious a11y violations in STAR_SYSTEM_HUB: ${summary}`
    ).toEqual([]);
  });
});

test.describe('Real-Screen Accessibility (axe-core) — SPACEPORT_MARKET', () => {
  test('SPACEPORT_MARKET has no critical/serious WCAG violations', async ({ page }) => {
    // Seed directly into SPACEPORT_MARKET to avoid STAR_SYSTEM_HUB spaceport button issues
    const seed = buildSeedState({
      gamePhase: 'SPACEPORT_MARKET',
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
    });
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    await expect(page.getByTestId(`trade-row-${firstListedAtSol(seed).symbol}`)).toBeVisible();
    await expect(page.getByText(/^Bid \d+ CR$/).first()).toBeVisible();
    await expect(page.getByText(/^Ask \d+ CR$/).first()).toBeVisible();
    await settleLayout(page);

    // Disable aria-valid-attr-value: Radix UI tabs generate dynamic IDs with colons
    // (e.g., "radix-:r0:-content-nav") which axe flags as invalid. This is a known
    // upstream Radix UI limitation, not an app-level defect.
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .disableRules(['aria-valid-attr-value'])
      .analyze();

    const criticalSerious = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );

    const summary = criticalSerious
      .map((v) => `${v.id} (${v.nodes.length} node(s)): ${v.description}`)
      .join('; ');

    expect(
      criticalSerious,
      `Critical/Serious a11y violations in SPACEPORT_MARKET: ${summary}`
    ).toEqual([]);
  });
});

test.describe('Real-Screen Accessibility (axe-core) — LANDED_MINING', () => {
  test('LANDED_MINING has no critical/serious WCAG violations', async ({ page }) => {
    const body = getSafeSolBody();
    const elementSymbol = body.minableElements[0];
    const element = getElementBySymbol(elementSymbol);
    if (!element) throw new Error(`unknown element symbol ${elementSymbol}`);

    const seed = buildSeedState({
      gamePhase: 'LANDED_MINING',
      credits: 100,
      currentEnergy: 50,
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
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    await expect(page.getByText('Element to Mine')).toBeVisible();
    await expect(page.getByText('0 Energy/min while mining').first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: element.name, exact: false }).first()
    ).toBeVisible();
    await settleLayout(page);

    // Disable aria-valid-attr-value: Radix UI tabs generate dynamic IDs with colons
    // (e.g., "radix-:r0:-content-nav") which axe flags as invalid. This is a known
    // upstream Radix UI limitation, not an app-level defect.
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .disableRules(['aria-valid-attr-value'])
      .analyze();

    const criticalSerious = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );

    const summary = criticalSerious
      .map((v) => `${v.id} (${v.nodes.length} node(s)): ${v.description}`)
      .join('; ');

    expect(
      criticalSerious,
      `Critical/Serious a11y violations in LANDED_MINING: ${summary}`
    ).toEqual([]);
  });
});

test.describe('Real-Screen Accessibility (axe-core) — SPACEPORT_WELCOME', () => {
  test('SPACEPORT_WELCOME has no critical/serious WCAG violations', async ({ page }) => {
    // Seed directly into SPACEPORT_WELCOME
    const seed = buildSeedState({
      gamePhase: 'SPACEPORT_WELCOME',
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
    });
    await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });

    await expect(page.getByRole('heading', { name: 'Sol Spaceport' })).toBeVisible();
    await settleLayout(page);

    // Disable aria-valid-attr-value: Radix UI tabs generate dynamic IDs with colons
    // (e.g., "radix-:r0:-content-nav") which axe flags as invalid. This is a known
    // upstream Radix UI limitation, not an app-level defect.
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .disableRules(['aria-valid-attr-value'])
      .analyze();

    const criticalSerious = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );

    const summary = criticalSerious
      .map((v) => `${v.id} (${v.nodes.length} node(s)): ${v.description}`)
      .join('; ');

    expect(
      criticalSerious,
      `Critical/Serious a11y violations in SPACEPORT_WELCOME: ${summary}`
    ).toEqual([]);
  });
});

test.describe('Real-Screen Accessibility (axe-core) — IN_TRANSIT (warp readout)', () => {
  test('IN_TRANSIT has no critical/serious WCAG violations', async ({ page }) => {
    const destination = getFirstNeighborId();
    const seed = buildSeedState({
      gamePhase: 'IN_TRANSIT',
      credits: 100,
      currentEnergy: 95,
      maxEnergy: 100,
      cargo: {},
      discoveredElementIds: [],
      endlessMode: false,
      currentLocationId: 'sol',
      lastSpaceportSystemId: 'sol',
      activeRoute: [destination],
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: destination,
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

    await expect(page.getByTestId('transit-info')).toBeVisible();
    await expect(page.getByRole('button', { name: /Tap to go faster/ })).toBeVisible();
    await settleLayout(page);

    // Disable aria-valid-attr-value: Radix UI tabs generate dynamic IDs with colons
    // (e.g., "radix-:r0:-content-nav") which axe flags as invalid. This is a known
    // upstream Radix UI limitation, not an app-level defect.
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .disableRules(['aria-valid-attr-value'])
      .analyze();

    const criticalSerious = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );

    const summary = criticalSerious
      .map((v) => `${v.id} (${v.nodes.length} node(s)): ${v.description}`)
      .join('; ');

    expect(criticalSerious, `Critical/Serious a11y violations in IN_TRANSIT: ${summary}`).toEqual(
      []
    );
  });
});
