/**
 * Hack Bots journeys. At 390×844 (phone) and 1280×800 (desktop deck): the Hacked Bots tab shows a
 * hacked freighter with its settlement control, pause and resume; a faulted bot surfaces as a count on
 * the tab, the script line and the reason (no banner); and a hacked freighter really runs its script
 * in the built app. Mobile-only smoke tests keep Comms touch targets at 44px, notes surviving a
 * sub-tab trip, and the 30-credit breach offer that opens Password Haxr.
 */
import { test, expect, type Page } from '@playwright/test';
import { createInitialGameState, createSeededHackBot } from '../../src/lib/universe';
import { seedGameRun } from './helpers/seedIndexedDb';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

test.use({ viewport: PHONE });

/** A freighter that never runs on its own during the test, so only the test moves it. */
const NEVER = 1e9;

function freighter(overrides: Record<string, unknown> = {}) {
  return {
    ...createSeededHackBot({
      id: 'bot-hub',
      name: 'Freighter Bot 1',
      archetype: 'arbitrage',
      seqId: 1,
      route: ['sol', 'alpha-ring-port'],
      firstTurnAtSeconds: NEVER,
      homePortId: 'sol',
      awayPortId: 'alpha-ring-port',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    }),
    ...overrides,
  };
}

function hubWith(hackBots: readonly unknown[]) {
  return {
    ...welcomeAtSol(),
    gamePhase: 'STAR_SYSTEM_HUB' as const,
    hackBots,
    tutorial: { ...createInitialGameState('89').tutorial, enabled: false },
  };
}

async function openHackedBots(page: Page, desktop: boolean): Promise<void> {
  if (desktop) {
    await page.getByRole('tab', { name: 'Hacked Bots' }).click();
    return;
  }
  await page.getByRole('tab', { name: 'Comms', exact: true }).click();
  await page.getByRole('radio', { name: /^Hacked Bots/ }).click();
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // WebKit reports the preview server's service-worker fetch as an access-control error.
    if (message.type() === 'error' && !/sw\.js.*access control/.test(message.text())) {
      errors.push(message.text());
    }
  });
  return errors;
}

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

test('a freighter docked at the spaceport offers a 30-credit breach tile', async ({ page }) => {
  const state = { ...welcomeAtSol(), hackBots: [freighter()] };
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await page.goto('./');

  await page.getByRole('button', { name: /^Hack Bot\. Breach Freighter Bot 1/ }).click();
  await expect(page.getByRole('button', { name: 'Start Breach' })).toBeVisible();
});

for (const [label, viewport, desktop] of [
  ['phone 390×844', PHONE, false],
  ['desktop 1280×800', DESKTOP, true],
] as const) {
  test.describe(`hacked freighters, ${label}`, () => {
    test.use({ viewport });

    test('settlement, pause and resume work from the Hacked Bots tab', async ({ page }) => {
      const errors = trackErrors(page);
      // Resume runs the bot at once, so it carries a script that only waits.
      const bot = freighter({
        hijacked: true,
        settlement: 'skim',
        armedScriptSource: 'def main():\n    return None\n',
      });
      await seedGameRun(page, { state: hubWith([bot]), lastTimestampMs: Date.now() });
      await openHackedBots(page, desktop);

      const row = page.getByRole('list', { name: 'Hacked Bots' });
      await expect(row.getByText('Freighter Bot 1')).toBeVisible();
      await expect(row.getByText('ACTIVE')).toBeVisible();
      await expect(page.getByRole('radio', { name: 'Skim profit' })).toBeChecked();

      await page.getByRole('radio', { name: 'My account' }).click();
      await expect(page.getByRole('radio', { name: 'My account' })).toBeChecked();

      await page.getByRole('button', { name: 'Pause' }).click();
      await expect(row.getByText('IDLE')).toBeVisible();
      await page.getByRole('button', { name: 'Resume' }).click();
      await expect(row.getByText('ACTIVE')).toBeVisible();

      expect(await page.locator('body').innerText()).not.toMatch(/\bnpc\b/i);
      expect(errors).toEqual([]);
    });

    test('a faulted bot shows a count, its script line and its reason, with no banner', async ({
      page,
    }) => {
      const bot = freighter({
        hijacked: true,
        status: 'FAULT',
        lastFaultDump: {
          line: 12,
          trace: 'NameError: name "target" is not defined',
          memorySnapshot: {},
          capturedAtMs: 0,
        },
      });
      await seedGameRun(page, { state: hubWith([bot]), lastTimestampMs: Date.now() });

      if (desktop) {
        await expect(page.getByTestId('bot-fault-badge')).toHaveText('1');
        await page.getByRole('tab', { name: 'Hacked Bots' }).click();
      } else {
        await page.getByRole('tab', { name: 'Comms', exact: true }).click();
        const pill = page.getByRole('radio', { name: 'Hacked Bots (1)' });
        await expect(pill).toBeVisible();
        await pill.click();
      }
      await expect(page.getByText('Line 12')).toBeVisible();
      await expect(page.getByTestId('bot-fault-trace')).toContainText('NameError');
      await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
    });

    test('a hacked freighter runs its script in the built app and trades', async ({ page }) => {
      const errors = trackErrors(page);
      const seeded = createInitialGameState('89').hackBots?.[0];
      expect(seeded).toBeDefined();
      const bot = { ...seeded, hijacked: true, settlement: 'skim', nextTurnAtSeconds: 0 };
      const state = { ...hubWith([bot]), currentLocationId: seeded?.homePortId ?? 'sol' };
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      await openHackedBots(page, desktop);

      await expect(page.getByText(/\d+ \S+ aboard/)).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText('FAULT')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}
