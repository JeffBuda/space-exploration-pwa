/**
 * Hack Bots smoke journey at a 390×844 iOS portrait viewport: Comms offers the Notes and Hacked Bots
 * sub-tabs with 44px targets, a note written under Notes survives a trip through another sub-tab,
 * and the Hacked Bots empty state renders with no console errors and no NPC wording.
 */
import { test, expect } from '@playwright/test';
import { createInitialGameState } from '../../src/lib/universe';
import { seedGameRun } from './helpers/seedIndexedDb';

test.use({ viewport: { width: 390, height: 844 } });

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

test('Comms offers Notes and Hacked Bots with 44px targets, and no console errors', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));

  await seedGameRun(page, { state: welcomeAtSol(), lastTimestampMs: Date.now() });
  await page.goto('./');
  await page.getByRole('tab', { name: 'Comms', exact: true }).click();

  for (const name of ['Notes', 'Hacked Bots']) {
    const radio = page.getByRole('radio', { name });
    await expect(radio).toBeVisible();
    const box = await radio.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  await page.getByRole('radio', { name: 'Hacked Bots' }).click();
  await expect(page.getByText(/No Hacked Bots yet/)).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/\bnpc\b/i);
  // WebKit reports the preview server's service-worker fetch as an access-control error. That is
  // the preview origin, not the Hack Bots screens, so only that exact message is set aside.
  const appProblems = problems.filter((text) => !/sw\.js.*access control/.test(text));
  expect(appProblems).toEqual([]);
});

test('a note written under Notes survives a trip through another Comms sub-tab', async ({
  page,
}) => {
  await seedGameRun(page, { state: welcomeAtSol(), lastTimestampMs: Date.now() });
  await page.goto('./');
  await page.getByRole('tab', { name: 'Comms', exact: true }).click();

  await page.getByRole('radio', { name: 'Notes' }).click();
  await page.getByRole('button', { name: 'New Note' }).click();
  await page.getByRole('button', { name: 'Untitled note' }).click();
  await page.getByRole('textbox', { name: 'Note title' }).fill('Route scan');
  await page.getByRole('textbox', { name: 'Note body' }).fill('Unrevealed ids: sys-7');
  await page.getByRole('button', { name: 'Back to Notes' }).click();

  await page.getByRole('radio', { name: 'Hacked Bots' }).click();
  await page.getByRole('radio', { name: 'Notes' }).click();
  await expect(page.getByRole('button', { name: /Route scan/ })).toBeVisible();
});
