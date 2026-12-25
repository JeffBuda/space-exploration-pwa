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
import { panIntoView } from './helpers/mapView';
import { confirmTransit, minimizePhaseSheet, waitForDrawerSettled } from './helpers/drawer';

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
  await locator.click();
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

/** A fully charted Sol board: contracts to several destinations, so a route filter visibly shrinks the list. */
function chartedSolBoard(): GameState {
  const all = Object.keys(createInitialGameState(BOARD_SEED).universeNodes);
  return { ...solSeed(), revealedNodeIds: all, scannedSystemIds: all };
}

function pickFilterDest(): {
  destination: string;
  listing: ContractListing;
  matches: number;
  total: number;
} {
  const seed = chartedSolBoard();
  const jobs = getAvailableContractsForPort(seed, 'sol');
  const counts = new Map<string, number>();
  for (const job of jobs)
    counts.set(job.destinationSystemId, (counts.get(job.destinationSystemId) ?? 0) + 1);
  const partial = [...counts.entries()].find(([, n]) => n >= 1 && n < jobs.length);
  if (!partial) throw new Error('charted Sol board has no partially-matching destination');
  const listing = jobs.find((job) => job.destinationSystemId === partial[0]);
  if (!listing) throw new Error('no listing for filter destination');
  return { destination: partial[0], listing, matches: partial[1], total: jobs.length };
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
        expect(text, `undiscovered ${name} leaked onto the Sol board`).not.toMatch(
          new RegExp(`→ ${name}\\b`)
        );
      }
    }
    await expect(
      page.getByText('Explore and scan more star systems to unlock longer trips and bigger payouts')
    ).toBeVisible();
  });

  test('each card answers worth-it, can-I-make-it and can-I-afford-it', async ({ page }) => {
    await seedGameRun(page, { state: solSeed(), lastTimestampMs: Date.now() });
    await tap(page, page.getByRole('button', { name: /^Job Board/ }));
    const cards = page.locator('[data-testid^="contract-listing-"]');
    const count = await cards.count();
    expect(count).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < count; i++) {
      const card = cards.nth(i);
      await expect(card).toContainText(/CR\/EN/);
      await expect(card).toContainText(/trip · |Route not charted yet/);
      const accept = card.getByRole('button', { name: /^Accept · deposit \d+ CR$/ });
      const acceptBox = await accept.boundingBox();
      expect(acceptBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await page.getByRole('radio', { name: 'Soonest' }).click();
    await expect(cards).toHaveCount(count);
    await expect(page.getByRole('radio', { name: 'Soonest' })).toBeChecked();
  });

  test('★ On the way filters to plotted-route stops, then restores the full board', async ({
    page,
  }) => {
    const { destination, listing, matches, total } = pickFilterDest();
    const state = { ...chartedSolBoard(), activeRoute: [destination] };

    await seedGameRun(page, { state, lastTimestampMs: Date.now() });
    await tap(page, page.getByRole('button', { name: /^Job Board/ }));
    const cards = page.locator('[data-testid^="contract-listing-"]');
    await expect(cards).toHaveCount(total);

    await page.getByRole('radio', { name: '★ On the way' }).click();
    await expect(page.getByRole('radio', { name: '★ On the way' })).toBeChecked();
    await expect(cards).toHaveCount(matches);
    await expect(page.getByTestId(`contract-listing-${listing.id}`)).toContainText('★ On the way');
    await expect(
      page.getByText(`${matches} of ${total} contracts on your plotted route or saved course`)
    ).toBeVisible();

    await page.getByRole('radio', { name: 'Best CR/EN' }).click();
    await expect(cards).toHaveCount(total);
  });

  test('★ On the way also honours the saved course when nothing is plotted', async ({ page }) => {
    const { destination, listing, matches } = pickFilterDest();
    const state: GameState = {
      ...chartedSolBoard(),
      activeRoute: [],
      routeSlots: { 'saved-course': [destination] },
    };

    await seedGameRun(page, { state, lastTimestampMs: Date.now() });
    await tap(page, page.getByRole('button', { name: /^Job Board/ }));
    await page.getByRole('radio', { name: '★ On the way' }).click();

    const cards = page.locator('[data-testid^="contract-listing-"]');
    await expect(cards).toHaveCount(matches);
    await expect(page.getByTestId(`contract-listing-${listing.id}`)).toBeVisible();
    await expect(page.getByTestId(`contract-listing-${listing.id}`)).toContainText('★ On the way');
  });

  test('expiry alert, sheet dock and bottom drawer never overlap', async ({ page }) => {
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
    expect(dock.y, 'the sheet dock sits inside the content').toBeGreaterThanOrEqual(main.y - 0.5);
    expect(dock.y + dock.height, 'sheet dock above help slot').toBeLessThanOrEqual(help.y + 0.5);
    expect(help.y + help.height, 'help slot above drawer').toBeLessThanOrEqual(drawer.y + 0.5);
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
    const card = page.getByTestId(`contract-listing-${listing.id}`);
    await expect(card).toContainText(/CR\/EN/);
    await expect(card).toContainText(/ trip · /);
    await tap(
      page,
      card.getByRole('button', { name: `Accept · deposit ${listing.depositCredits} CR` })
    );
    await expect(page.getByTestId(`active-contract-${listing.id}`)).toBeVisible();
    await expect(page.getByText(`1 / 4`, { exact: false }).first()).toBeVisible();

    await tap(page, page.getByRole('button', { name: 'Back to Spaceport' }));

    // Plot the 1-hop route on the star map beneath the Spaceport sheet and warp.
    await minimizePhaseSheet(page);
    await expect(page.locator(MAP_SELECTOR)).toBeVisible();
    // Wait for the destination node itself (auto-fit lays the SVG out
    // asynchronously) instead of sleeping a fixed interval.
    const destinationStar = page.locator(`svg g[aria-label="${destination}"]`);
    await expect(destinationStar).toBeVisible();
    await panIntoView(page, destinationStar);
    await tap(page, destinationStar);
    await tap(page, page.getByRole('button', { name: /^Route to / }));
    await tap(
      page,
      page
        .getByRole('dialog', { name: /^Route to / })
        .getByRole('button', { name: 'Begin Transit', exact: true })
    );
    await confirmTransit(page);
    await expect(page.getByTestId('transit-info')).toBeVisible();

    const goFaster = page.getByRole('button', { name: /Tap to go faster/ });
    const complete = page.getByRole('button', { name: /^Deliver 1 · \+\d+ CR$/ });
    for (let i = 0; i < 400 && !(await complete.isVisible()); i++) {
      try {
        await goFaster.click({ timeout: 1_000 });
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
