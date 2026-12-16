/**
 * WI-10 market redesign (iPhone 14, 390x844): a searchable list of 56 px rows, filter pills,
 * and a bottom trade sheet that never lets the player overspend.
 *
 * Each Spaceport lists only a seeded subset of elements, so these tests pick their elements from
 * the seeded Sol listing rather than assuming a fixed set.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { buildSeedState } from './helpers/universe';
import { marketAt, type PortPrice } from '../../src/lib/universe';

function marketSeed(overrides: Parameters<typeof buildSeedState>[0] = {}) {
  return buildSeedState({
    gamePhase: 'SPACEPORT_MARKET',
    credits: 100,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: {},
    discoveredElementIds: [],
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    ...overrides,
  });
}

/** The elements Sol lists, in atomic-number order. */
function listedAtSol(state: ReturnType<typeof marketSeed>): PortPrice[] {
  return Object.values(marketAt(state.portMarkets, 'sol').prices);
}

function need<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`expected ${what}`);
  return value;
}

test.describe('Spaceport market', () => {
  test('rows are at least 56 px tall and search narrows the list', async ({ page }) => {
    const state = marketSeed();
    const listed = listedAtSol(state);
    const first = need(listed[0], 'a listed element at Sol');
    const last = need(listed[listed.length - 1], 'a second listed element at Sol');
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });
    const firstRow = page.getByTestId(`trade-row-${first.symbol}`);
    await expect(firstRow).toBeVisible();
    expect((await firstRow.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(56);

    await page.getByRole('searchbox', { name: 'Search market' }).fill(last.name);
    await expect(page.getByTestId(`trade-row-${last.symbol}`)).toBeVisible();
    if (first.symbol !== last.symbol) {
      await expect(firstRow).toHaveCount(0);
    }
    await page.getByRole('searchbox', { name: 'Search market' }).fill('zzzz');
    await expect(page.getByText('Nothing matches.')).toBeVisible();
  });

  test('the ★ For Codex filter follows what is discovered', async ({ page }) => {
    const state = marketSeed();
    const [first, second] = listedAtSol(state);
    await seedGameRun(page, {
      state: { ...state, discoveredElementIds: [first.atomicNumber] },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByTestId(`trade-row-${first.symbol}`)).toBeVisible();
    await page.getByRole('radio', { name: '★ For Codex' }).click();
    await expect(page.getByTestId(`trade-row-${first.symbol}`)).toHaveCount(0);
    await expect(page.getByTestId(`trade-row-${second.symbol}`)).toContainText('★ New');
  });

  test('the trade sheet fits the viewport, blocks overspending and nothing-to-sell', async ({
    page,
  }) => {
    const state = marketSeed({ credits: 10 });
    const pricey = need(
      listedAtSol(state).find((element) => element.ask > 10),
      'a listed element priced above 10 Credits at Sol'
    );
    await seedGameRun(page, { state, lastTimestampMs: Date.now() });
    await page.getByTestId(`trade-row-${pricey.symbol}`).click();
    const sheet = page.getByRole('dialog', { name: `Trade ${pricey.name}` });
    await expect(sheet).toBeVisible();
    const sheetBox = await sheet.boundingBox();
    expect((sheetBox?.y ?? 0) + (sheetBox?.height ?? 0)).toBeLessThanOrEqual(844);
    await expect(page.getByRole('button', { name: `Buy ${pricey.name}` })).toBeDisabled();
    await expect(page.getByText('Not enough credits for one unit.')).toBeVisible();
    await page.getByRole('radio', { name: 'Sell' }).click();
    await expect(page.getByText('Nothing in your hold to sell.')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet).toHaveCount(0);
  });
});
