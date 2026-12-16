/**
 * Spaceport Bank journeys (seeded at the Sol spaceport welcome):
 * open the bank from the hub tile, take a loan through its terms sheet,
 * read the balance sheet under Comms, then pay it off early from the Game
 * tab's Pay Balance button through its confirmation sheet.
 */
import { test, expect } from '@playwright/test';
import { createInitialGameState } from '../../src/lib/universe';
import { seedGameRun } from './helpers/seedIndexedDb';

function welcomeAtSol() {
  return {
    ...createInitialGameState('89'),
    gamePhase: 'SPACEPORT_WELCOME' as const,
    credits: 1000,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: {},
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
  };
}

test('take a loan at the bank and pay it off from the Game tab', async ({ page }) => {
  await seedGameRun(page, { state: welcomeAtSol(), lastTimestampMs: Date.now() });
  await page.goto('./');

  await page.getByRole('button', { name: /Open Spaceport Bank/ }).click();
  await expect(page.getByRole('heading', { name: 'Sol Spaceport Bank' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Loan offers' })).toBeVisible();

  const takeButtons = page.getByRole('button', { name: /^Take loan of/ });
  expect(await takeButtons.count()).toBeGreaterThan(0);
  await takeButtons.first().click();

  const termsSheet = page.getByRole('dialog');
  await expect(termsSheet.getByLabel('Loan terms')).toBeVisible();
  await termsSheet.getByRole('button', { name: 'Take Loan' }).click();

  await expect(page.getByText(/1 of 5 loan slots used/)).toBeVisible();
  await expect(page.getByText(/Loan #1: principal left/)).toBeVisible();

  await page.getByRole('tab', { name: 'Comms', exact: true }).click();
  await page.getByRole('radio', { name: 'Financials' }).click();
  await expect(page.getByRole('region', { name: 'Liabilities' })).toContainText('Bank loans');
  await expect(page.getByLabel('Net worth')).toBeVisible();

  await page.getByRole('tab', { name: 'Game', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bank loans' })).toBeVisible();
  await page.getByRole('button', { name: /Pay balance of/ }).click();
  const payoffSheet = page.getByRole('dialog');
  await expect(payoffSheet.getByLabel('Payoff')).toBeVisible();
  await payoffSheet.getByRole('button', { name: /^Pay \d/ }).click();

  await expect(page.getByRole('heading', { name: 'Bank loans' })).toHaveCount(0);
});
