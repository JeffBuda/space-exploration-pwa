/**
 * The fresh-device minigame demo journey, exactly as a player demos the games
 * on a phone that has never downloaded the PWA: no seeded save, no shortcuts.
 *
 *   GitHub Pages URL → accept the intro → ⋯ → Developer → the Minigames section
 *   is there promptly → Practice a game → finish it → Continue returns to the
 *   main game → ⋯ → Developer again → Practice a different game → finish →
 *   Continue returns again.
 *
 * Two regressions lived here: on a fresh device the lazy Developer panel and
 * game chunks were fetched cold (and a failed fetch was cached for the
 * session), and a finished run held its result with no on-screen way back —
 * acknowledgement existed only as a StarBot chat command.
 */
import { test, expect, type Page } from '@playwright/test';

/** Each launch renders the whole App; a loaded runner needs more than the default 25 s. */
test.setTimeout(90_000);

async function openDeveloperMinigames(page: Page) {
  await page.getByRole('button', { name: 'More options', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'More' })
    .getByRole('button', { name: /^Developer\./ })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Developer' });
  // The heading assertion carries the "promptly" contract: the default expect
  // timeout (5 s) covers chunk load + render on a cold device.
  await expect(sheet.getByRole('heading', { name: 'Minigames' })).toBeVisible();
  return sheet;
}

async function practiceAndReturn(page: Page, gameTitle: string) {
  const sheet = await openDeveloperMinigames(page);
  const practice = sheet.getByRole('button', { name: `Practice ${gameTitle}` });
  await practice.scrollIntoViewIfNeeded();
  await practice.click();
  // The menu closes over the game; its dock is the last piece to appear.
  await expect(page.getByRole('button', { name: /Roll d100 instead/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Finish the run the deterministic way, then acknowledge with the dock tap.
  await page.getByRole('button', { name: /Roll d100 instead/ }).click();
  await expect(page.getByRole('button', { name: `Continue from ${gameTitle}` })).toBeVisible();
  await page.getByRole('button', { name: `Continue from ${gameTitle}` }).click();
  // Back on the main game (the spaceport welcome screen the run started from),
  // with the menu closed and the held result settled.
  await expect(page.getByRole('heading', { name: /Spaceport$/ })).toBeVisible();
  await expect(page.getByTestId('minigame-result-dock')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'More options', exact: true })).toBeVisible();
}

test('fresh device: intro → Developer minigames → practice → Continue → a second game', async ({
  page,
}) => {
  await page.goto('/space-exploration-pwa/');
  await page.getByRole('button', { name: 'Begin mission', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Spaceport$/ })).toBeVisible();

  await practiceAndReturn(page, 'Soldiering');
  // The whole point of the demo loop: straight back into Developer for another.
  await practiceAndReturn(page, 'Pirate Ambush');
});

test('fresh device: a practice run from the intro screen returns to the intro', async ({
  page,
}) => {
  await page.goto('/space-exploration-pwa/');
  await expect(page.getByRole('button', { name: 'Begin mission', exact: true })).toBeVisible();

  const sheet = await openDeveloperMinigames(page);
  const practice = sheet.getByRole('button', { name: 'Practice Soldiering' });
  await practice.scrollIntoViewIfNeeded();
  await practice.click();
  await expect(page.getByRole('button', { name: /Roll d100 instead/ })).toBeVisible();
  await page.getByRole('button', { name: /Roll d100 instead/ }).click();
  await expect(page.getByRole('button', { name: 'Continue from Soldiering' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue from Soldiering' }).click();

  // Nothing was applied and the intro is still waiting to be begun.
  await expect(page.getByRole('button', { name: 'Begin mission', exact: true })).toBeVisible();
  await expect(page.getByTestId('minigame-result-dock')).toHaveCount(0);
});
