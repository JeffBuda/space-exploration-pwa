/**
 * The fresh-device minigame demo journey, exactly as a player demos the games
 * on a phone that has never downloaded the PWA: no seeded save, no shortcuts.
 *
 *   GitHub Pages URL → accept the intro → ⋯ → Developer → the Minigames section
 *   is there promptly → Practice a game → Flip a Quark from its Instructions
 *   stage → Results → OK returns to the main game → ⋯ → Developer again →
 *   Practice a different game → finish → OK returns again.
 *
 * The games are migrated ones (Mining Probe Lander, Core Ignition): their
 * Instructions stage carries the Flip-a-Quark CTA that finishes a run
 * deterministically. (Un-migrated games start straight in chromeless play —
 * see MinigameStageShell's temporary T5 adapter.)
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

async function practiceViaFlipAndReturn(page: Page, gameTitle: string) {
  const sheet = await openDeveloperMinigames(page);
  const practice = sheet.getByRole('button', { name: `Practice ${gameTitle}` });
  await practice.scrollIntoViewIfNeeded();
  await practice.click();
  // The menu closes; the Instructions stage's Flip-a-Quark CTA finishes the run.
  const flip = page.getByRole('button', { name: /Flip a Quark/ });
  await expect(flip).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await flip.click();
  // The held result shows on the Results stage; OK acknowledges it.
  await expect(page.getByTestId('minigame-results')).toBeVisible();
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  // Back on the main game (the spaceport welcome screen the run started from),
  // with the menu closed and the held result settled.
  await expect(page.getByRole('heading', { name: /Spaceport$/ })).toBeVisible();
  await expect(page.getByTestId('minigame-results')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'More options', exact: true })).toBeVisible();
}

test('fresh device: intro → Developer minigames → practice → OK → a second game', async ({
  page,
}) => {
  await page.goto('/space-exploration-pwa/');
  await page.getByRole('button', { name: 'Begin mission', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Spaceport$/ })).toBeVisible();

  await practiceViaFlipAndReturn(page, 'Mining Probe Lander');
  // The whole point of the demo loop: straight back into Developer for another.
  await practiceViaFlipAndReturn(page, 'Core Ignition');
});

test('fresh device: a practice run from the intro screen returns to the intro', async ({
  page,
}) => {
  await page.goto('/space-exploration-pwa/');
  await expect(page.getByRole('button', { name: 'Begin mission', exact: true })).toBeVisible();

  const sheet = await openDeveloperMinigames(page);
  const practice = sheet.getByRole('button', { name: 'Practice Core Ignition' });
  await practice.scrollIntoViewIfNeeded();
  await practice.click();
  const flip = page.getByRole('button', { name: /Flip a Quark/ });
  await expect(flip).toBeVisible();
  await flip.click();
  await expect(page.getByTestId('minigame-results')).toBeVisible();
  await page.getByRole('button', { name: 'OK', exact: true }).click();

  // Nothing was applied and the intro is still waiting to be begun.
  await expect(page.getByRole('button', { name: 'Begin mission', exact: true })).toBeVisible();
  await expect(page.getByTestId('minigame-results')).toHaveCount(0);
});
