import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seedGameRun } from './helpers/seedIndexedDb';
import { buildSeedState, getSafeSolBody } from './helpers/universe';
import { getElementBySymbol } from '../../src/lib/game';

async function waitForHud(page: Page, _expectedCredits: number): Promise<void> {
  // HUD renders credits as a StatusBadge number followed by "Credits" label
  // Use the same approach as the UAT test helper: find "Credits" label and get previous sibling
  await expect(page.getByText('Credits')).toBeVisible();
  const creditsText = await page.evaluate(() => {
    const label = Array.from(document.querySelectorAll('span')).find(
      (node) => node.textContent === 'Credits'
    );
    return label?.previousElementSibling?.textContent?.trim() ?? null;
  });
  // We don't assert the exact value here, just that it's a valid number
  expect(creditsText).not.toBeNull();
  expect(Number(creditsText)).toBeGreaterThanOrEqual(0);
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
  await expect(page.getByRole('heading', { name: 'Sol', exact: true }).first()).toBeVisible();
  await waitForHud(page, 100);
}

test.describe.configure({ retries: 0 });

test.describe('Real-Screen Accessibility (axe-core) — STAR_SYSTEM_HUB', () => {
  test('STAR_SYSTEM_HUD has no critical/serious WCAG violations', async ({ page }) => {
    await seedSolHub(page);

    // Wait for HUD and drawer to be fully rendered
    await expect(page.getByRole('tab', { name: 'Nav', exact: true })).toBeVisible();
    await page.waitForTimeout(300); // Let layout settle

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

    await expect(page.getByRole('combobox', { name: 'Select Element', exact: true })).toBeVisible();
    await expect(page.getByText(/^Bid \d+ CR$/)).toBeVisible();
    await expect(page.getByText(/^Ask \d+ CR$/)).toBeVisible();
    await page.waitForTimeout(300);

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
    await expect(page.getByText('0 EN/m (Mining)').first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: element.name, exact: false }).first()
    ).toBeVisible();
    await page.waitForTimeout(300);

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

    await expect(page.getByText('Sol Spaceport')).toBeVisible();
    await page.waitForTimeout(300);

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

test.describe('Real-Screen Accessibility (axe-core) — IN_TRANSIT (StarTravelScreen)', () => {
  test('IN_TRANSIT has no critical/serious WCAG violations', async ({ page }) => {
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
      activeRoute: ['alpha'],
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: 'alpha',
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

    await expect(page.getByText('Warp progress')).toBeVisible();
    await expect(page.getByRole('button', { name: /Cancel Hop \(Emergency Drop\)/ })).toBeVisible();
    await page.waitForTimeout(300);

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
