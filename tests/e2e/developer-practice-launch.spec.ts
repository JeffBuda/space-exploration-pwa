import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed } from './helpers/phaseScenarios';

/** Every game's Practice button in the Developer menu, by its title in the Debug tab. */
const GAMES = ['Pirate Ambush', 'Mining Probe Lander', 'Soldiering'] as const;

/** Each game's own start verb on its Instructions screen. */
const START_LABELS: Readonly<Record<(typeof GAMES)[number], string>> = {
  'Pirate Ambush': 'Start Jamming',
  'Mining Probe Lander': 'Start Landing',
  Soldiering: 'Start Routing',
};

/** Each launch renders the whole App; a loaded runner needs more than the default 25 s. */
test.setTimeout(60_000);

async function openDeveloperMenu(page: Page, phone: boolean): Promise<void> {
  if (phone) {
    await page.getByRole('tab', { name: 'Game', exact: true }).click();
    await page.getByRole('radio', { name: 'Developer', exact: true }).click();
  } else {
    await page.getByRole('tab', { name: 'Debug', exact: true }).click();
  }
}

for (const [label, width, height, phone] of [
  ['phone', 390, 844, true],
  ['desktop', 1280, 800, false],
] as const) {
  test.describe(`Developer menu practice launch (${label})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height });
      await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
      await page.goto('/space-exploration-pwa/');
    });

    for (const game of GAMES) {
      test(`${game} starts from its Practice button and shows the game's dock`, async ({
        page,
      }) => {
        await openDeveloperMenu(page, phone);
        const practice = page.getByRole('button', { name: `Practice ${game}` });
        await practice.scrollIntoViewIfNeeded();
        await practice.click();
        // Every game opens on Instructions with its own start verb + Flip a Quark.
        await expect(page.getByRole('button', { name: /Flip a Quark/ })).toBeVisible();
        await expect(
          page.getByRole('button', { name: START_LABELS[game], exact: true })
        ).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
      });
    }
  });
}

test('the Soldiering practice run on a phone is the game, not the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await page.goto('/space-exploration-pwa/');
  await openDeveloperMenu(page, true);
  await page.getByRole('button', { name: 'Practice Soldiering' }).click();
  await expect(page.getByRole('button', { name: 'Start Routing', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start Routing', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Gate G1:/ })).toBeVisible();
});
