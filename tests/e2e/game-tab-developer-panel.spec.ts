/**
 * The Developer panel inside the phone Game tab: opening the Game tab and its
 * Developer channel keeps the drawer geometry clean at phone heights, and the
 * minigame tuning stays reachable because sections start collapsed behind
 * their headers.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed } from './helpers/phaseScenarios';
import { expectCleanLayout, expectNoDocumentOverflow } from './helpers/layoutAudit';

test.setTimeout(60_000);

async function openDeveloperPanel(page: Page) {
  await page.getByRole('tab', { name: 'Game', exact: true }).click();
  await page.getByRole('radio', { name: 'Developer', exact: true }).click();
  return page.getByTestId('bottom-drawer');
}

for (const [label, height] of [
  ['390x844', 844],
  ['390x667 short height', 667],
] as const) {
  test.describe(`Developer panel in the Game tab (${label})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height });
      await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
      await page.goto('/space-exploration-pwa/');
    });

    test('opens Developer without document overflow and keeps the Game tab visible', async ({
      page,
    }) => {
      const panel = await openDeveloperPanel(page);
      await expect(panel.getByRole('heading', { name: 'Minigames' })).toBeVisible();
      await expectCleanLayout(page, `Developer panel ${label}`);
      await expectNoDocumentOverflow(page, `Developer panel ${label}`);
    });

    test('minigame sections start collapsed and expand to their steppers', async ({ page }) => {
      const panel = await openDeveloperPanel(page);
      const expand = panel.getByRole('button', { name: 'Expand Mining Probe Lander tuning' });
      await expect(expand).toHaveAttribute('aria-expanded', 'false');
      // The card may sit below the panel's fold: scroll the panel (never the
      // document) to its header, expand, then scroll to a revealed stepper.
      await expand.scrollIntoViewIfNeeded();
      await expect(expand).toBeVisible();
      await expand.click();
      const collapse = panel.getByRole('button', { name: 'Collapse Mining Probe Lander tuning' });
      await expect(collapse).toHaveAttribute('aria-expanded', 'true');
      const stepper = panel.getByRole('spinbutton', { name: /^Mining Probe Lander: Gravity/ });
      await stepper.scrollIntoViewIfNeeded();
      await expect(stepper).toBeVisible();
      await expectCleanLayout(page, `Expanded minigame tuning ${label}`);
      await expectNoDocumentOverflow(page, `Expanded minigame tuning ${label}`);
    });
  });
}
