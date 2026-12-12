/**
 * The phone HUD `⋯` menu as an iOS bottom sheet (BT-4/BT-5/BT-10/BT-11 contracts):
 * real locator clicks, the sheet docks to the bottom edge, the document never
 * overflows, and the Developer panel's minigame tuning stays reachable at a
 * short phone height because sections start collapsed behind their headers.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed } from './helpers/phaseScenarios';
import { expectCleanLayout, expectNoDocumentOverflow } from './helpers/layoutAudit';

test.setTimeout(60_000);

async function openDeveloperSheet(page: Page) {
  await page.getByRole('button', { name: 'More options' }).click();
  const sheet = page.getByRole('dialog', { name: 'More' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: /^Developer\./ }).click();
  return page.getByRole('dialog', { name: 'Developer' });
}

for (const [label, height] of [
  ['390x844', 844],
  ['390x667 short height', 667],
] as const) {
  test.describe(`Developer bottom sheet (${label})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height });
      await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
      await page.goto('/space-exploration-pwa/');
    });

    test('chooser docks to the bottom edge and opens Developer without document overflow', async ({
      page,
    }) => {
      await page.getByRole('button', { name: 'More options' }).click();
      const chooser = page.getByRole('dialog', { name: 'More' });
      const box = await chooser.boundingBox();
      if (box === null) throw new Error('chooser sheet has no bounding box');
      // Docked sheet: its bottom edge sits on the viewport's bottom edge.
      expect(box.y + box.height).toBeGreaterThan(height - 2);
      expect(box.x).toBeLessThanOrEqual(1);
      // The dismiss ✕ stays a 44px square in the top-right corner — it must not
      // stretch into a full-width row under the title on mobile.
      const closeBox = await chooser.getByRole('button', { name: 'Close' }).boundingBox();
      if (closeBox === null) throw new Error('sheet Close button has no bounding box');
      expect(closeBox.width).toBeLessThanOrEqual(60);
      expect(closeBox.height).toBeLessThanOrEqual(60);
      expect(closeBox.x + closeBox.width).toBeGreaterThan(390 - 80);
      await chooser.getByRole('button', { name: /^Developer\./ }).click();
      const sheet = page.getByRole('dialog', { name: 'Developer' });
      await expect(sheet.getByRole('button', { name: 'Back' })).toBeVisible();
      await expectCleanLayout(page, `Developer sheet ${label}`);
      await expectNoDocumentOverflow(page, `Developer sheet ${label}`);
    });

    test('minigame sections start collapsed and expand to their steppers', async ({ page }) => {
      const sheet = await openDeveloperSheet(page);
      const expand = sheet.getByRole('button', { name: 'Expand Mining Probe Lander tuning' });
      await expect(expand).toHaveAttribute('aria-expanded', 'false');
      // The card may sit below the sheet's fold: scroll the sheet (never the
      // document) to its header, expand, then scroll to a revealed stepper.
      await expand.scrollIntoViewIfNeeded();
      await expect(expand).toBeVisible();
      await expand.click();
      const collapse = sheet.getByRole('button', { name: 'Collapse Mining Probe Lander tuning' });
      await expect(collapse).toHaveAttribute('aria-expanded', 'true');
      const stepper = sheet.getByRole('spinbutton', { name: /^Mining Probe Lander: Gravity/ });
      await stepper.scrollIntoViewIfNeeded();
      await expect(stepper).toBeVisible();
      await expectCleanLayout(page, `Expanded minigame tuning ${label}`);
      await expectNoDocumentOverflow(page, `Expanded minigame tuning ${label}`);
    });
  });
}
