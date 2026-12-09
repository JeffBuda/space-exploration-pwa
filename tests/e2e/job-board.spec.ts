/**
 * Spaceport Job Board journeys (iPhone 14, 390x844).
 *
 * - Fog of war: the Sol board never names a system the player has not discovered.
 * - Layout: the contract-expiry alert (help slot), the action dock and the bottom
 *   drawer stack without overlapping.
 * - Delivery: accept a local contract, fly to its destination, Complete Delivery.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import {
  createInitialGameState,
  generateUniverseFromSeed,
  getAvailableContractsForPort,
  type ContractListing,
  type GameState,
} from '../../src/lib/universe';
import { seedGameRun } from './helpers/seedIndexedDb';
import { waitForDrawerSettled } from './helpers/drawer';

const MAP_SELECTOR = '[data-testid="star-map-canvas"]';

/**
 * Contracts only link Starports, so this board needs a sector whose Sol has Starport
 * neighbors it already knows at the start (the shared UAT seed's Sol has none).
 */
const BOARD_SEED = '89';
const BOARD_UNIVERSE = generateUniverseFromSeed(BOARD_SEED);

function nodeName(id: string): string {
  return BOARD_UNIVERSE.universeNodes[id]?.name ?? id;
}

function buildSeedState(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(BOARD_SEED), ...overrides };
}

async function tap(page: Page, locator: Locator): Promise<void> {
  await locator.dispatchEvent('click');
}

function solSeed(overrides: Parameters<typeof buildSeedState>[0] = {}) {
  return buildSeedState({
    gamePhase: 'SPACEPORT_WELCOME',
    credits: 1000,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: {},
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    ...overrides,
  });
}

/**
 * A passenger contract to a 1-hop neighbor: deliverable without any cargo, with a
 * deadline of an hour or more (or none) so a slow CI run can't expire it mid-flight.
 */
function pickLocalPassenger(): ContractListing {
  const listing = getAvailableContractsForPort(solSeed(), 'sol').find(
    (job) =>
      job.kind === 'passenger' &&
      job.hopCount === 1 &&
      (job.timeLimitSeconds === null || job.timeLimitSeconds >= 3600)
  );
  if (!listing) throw new Error('generated Sol board has no 1-hop passenger contract');
  return listing;
}

async function box(page: Page, testId: string) {
  const b = await page.getByTestId(testId).boundingBox();
  if (!b) throw new Error(`${testId} has no bounding box`);
  return b;
}

test.describe('Spaceport Job Board', () => {
  test('Sol board only offers discovered systems', async ({ page }) => {
    await seedGameRun(page, { state: solSeed(), lastTimestampMs: Date.now() });
    await tap(page, page.getByRole('button', { name: /^Job Board/ }));
    await expect(page.getByRole('heading', { name: 'Sol Job Board' })).toBeVisible();

    const rows = page.locator('[data-testid^="contract-listing-"]');
    expect(await rows.count()).toBeGreaterThanOrEqual(3);
    const rowTexts = await rows.allInnerTexts();

    const revealed = new Set(BOARD_UNIVERSE.revealedNodeIds);
    const hidden = Object.keys(BOARD_UNIVERSE.universeNodes).filter((id) => !revealed.has(id));
    expect(hidden.length).toBeGreaterThan(0);
    for (const id of hidden) {
      const name = nodeName(id);
      for (const text of rowTexts) {
        expect(text, `undiscovered ${name} leaked onto the Sol board`).not.toContain(`→ ${name} ·`);
      }
    }
    await expect(
      page.getByText('Explore and scan more star systems to unlock Mid-Range & Epic contracts')
    ).toBeVisible();
  });

  test('expiry alert, action dock and bottom drawer never overlap', async ({ page }) => {
    const expired = {
      id: 'job-sol-x',
      kind: 'passenger' as const,
      title: 'Ada Voss',
      originSystemId: 'sol',
      destinationSystemId: BOARD_UNIVERSE.revealedNodeIds[1] ?? 'sol',
      depositCredits: 20,
      bidCredits: 200,
      expiredAtTick: 90,
    };
    const state = solSeed({ gamePhase: 'SPACEPORT_JOB_BOARD', recentExpiredContracts: [expired] });
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });

    const alert = page.getByRole('alert', { name: 'Contract alert' });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Contract Expired');
    await expect(alert).toContainText('Ada Voss');
    await expect(alert).toContainText('0/4 active');
    await expect(page.getByTestId('screen-action-dock')).toBeVisible();
    await waitForDrawerSettled(page);

    const help = await box(page, 'help-bar');
    const dock = await box(page, 'screen-action-dock');
    const drawer = await box(page, 'bottom-drawer');
    const main = await box(page, 'screen-main');
    const viewport = page.viewportSize();
    expect(viewport).toEqual({ width: 390, height: 844 });
    expect(main.y + main.height, 'content above help slot').toBeLessThanOrEqual(help.y + 0.5);
    expect(help.y + help.height, 'help slot above dock').toBeLessThanOrEqual(dock.y + 0.5);
    expect(dock.y + dock.height, 'dock above drawer').toBeLessThanOrEqual(drawer.y + 0.5);
    expect(drawer.y + drawer.height).toBeLessThanOrEqual((viewport?.height ?? 0) + 0.5);

    // Dismissing clears the alert slot.
    await tap(page, page.getByRole('button', { name: 'Dismiss contract alert' }));
    await expect(alert).toHaveCount(0);
  });

  test('accept a local contract, fly to the destination and complete the delivery', async ({
    page,
  }) => {
    const listing = pickLocalPassenger();
    const destination = nodeName(listing.destinationSystemId);
    await seedGameRun(page, { state: solSeed(), lastTimestampMs: Date.now() });

    await tap(page, page.getByRole('button', { name: /^Job Board/ }));
    await tap(page, page.getByTestId(`contract-listing-${listing.id}`));
    await expect(page.getByRole('region', { name: 'Contract detail' })).toBeVisible();
    await tap(
      page,
      page.getByRole('button', { name: `Accept Contract (-${listing.depositCredits} CR)` })
    );
    await expect(page.getByTestId(`active-contract-${listing.id}`)).toBeVisible();
    await expect(page.getByText(`1 / 4`, { exact: false }).first()).toBeVisible();

    await tap(page, page.getByRole('button', { name: 'Leave Job Board' }));

    // Plot the 1-hop route on the Nav map and warp.
    await tap(page, page.getByRole('tab', { name: 'Map', exact: true }));
    await expect(page.locator(MAP_SELECTOR)).toBeVisible();
    await page.waitForTimeout(500);
    await tap(page, page.locator(`svg g[aria-label="${destination}"]`));
    await tap(page, page.getByRole('button', { name: 'Engage warp', exact: true }));
    await expect(page.getByText('Warp progress')).toBeVisible();

    const goFaster = page.getByRole('button', { name: /Tap to go faster/ });
    const complete = page.getByRole('button', { name: /^Complete Delivery/ });
    for (let i = 0; i < 400 && !(await complete.isVisible()); i++) {
      try {
        await goFaster.dispatchEvent('click', undefined, { timeout: 1_000 });
      } catch {
        // The clicker unmounts the instant the hop completes.
      }
      await page.waitForTimeout(0);
    }
    await expect(complete).toBeVisible();
    await tap(page, complete);
    await expect(complete).toHaveCount(0);
    await expect(page.getByTestId(`active-contract-${listing.id}`)).toHaveCount(0);
  });
});
