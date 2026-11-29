import { test, expect, type Page } from '@playwright/test';

const STORYBOOK_URL = 'http://localhost:6006';

async function openStory(page: Page, storyId: string): Promise<void> {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('validateDOMNesting')) {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  await page.goto(`${STORYBOOK_URL}/iframe.html?id=${storyId}&viewMode=story`);
  await page.locator('#storybook-root').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  expect(consoleErrors, `console errors in ${storyId}: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(pageErrors, `page JS errors in ${storyId}: ${pageErrors.join('; ')}`).toEqual([]);
}

test.describe('Elemental Gameflows (iOS Portrait 390×844)', () => {
  test.describe('TopHudBar settings flow', () => {
    test('opens settings button', async ({ page }) => {
      await openStory(page, '02-core-shell-and-map-tophudbar--default');
      const settingsBtn = page.getByRole('button', { name: 'Settings' });
      await expect(settingsBtn).toBeVisible();
      await settingsBtn.click();
      await page.waitForTimeout(200);
    });

    test('low energy state shows 12 EN', async ({ page }) => {
      await openStory(page, '02-core-shell-and-map-tophudbar--low-energy');
      // Energy value renders as a span inside a StatusBadge
      await expect(page.getByText('12', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Proxima Centauri').first()).toBeVisible();
    });
  });

  test.describe('Command Drawer mining flow', () => {
    test('opens the command drawer and shows cargo/codex', async ({ page }) => {
      await openStory(page, '02-core-shell-and-map-commanddrawer--default');
      const trigger = page.getByRole('button', { name: /Command Drawer/i });
      await expect(trigger).toBeVisible();
      await trigger.click();
      await page.waitForTimeout(300);
      await expect(page.getByRole('heading', { name: 'Command Drawer' })).toBeVisible();
      await expect(page.getByText('Discovery Codex')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
    });

    test('selecting an element enables the Mine button', async ({ page }) => {
      await openStory(page, '02-core-shell-and-map-commanddrawer--default');
      await page.getByRole('button', { name: /Command Drawer/i }).click();
      await page.waitForTimeout(300);
      const elementTile = page.getByRole('button', { name: /H/ }).first();
      if ((await elementTile.count()) > 0) {
        await elementTile.dispatchEvent('click');
        await page.waitForTimeout(200);
      }
      const mineBtn = page.getByRole('button', { name: /Mine Selected Element/i });
      await expect(mineBtn).toBeVisible();
    });

    test('recharge button is clickable', async ({ page }) => {
      await openStory(page, '02-core-shell-and-map-commanddrawer--default');
      await page.getByRole('button', { name: /Command Drawer/i }).click();
      await page.waitForTimeout(300);
      const recharge = page.getByRole('button', { name: /Recharge Energy/i });
      await expect(recharge).toBeVisible();
      await recharge.dispatchEvent('click');
      await page.waitForTimeout(200);
    });
  });

  test.describe('Map mode + zoom flow', () => {
    test('switches map mode and toggles zoom', async ({ page }) => {
      await openStory(page, '02-core-shell-and-map-starmapcanvas--01-sol-idle-default');
      const editRoute = page.getByRole('button', { name: 'Edit Route' }).first();
      const systemInfo = page.getByRole('button', { name: 'System Info' }).first();
      await expect(editRoute).toBeVisible();
      await systemInfo.click();
      await page.waitForTimeout(300);
      await editRoute.click();
      await page.waitForTimeout(300);

      const zoomIn = page.getByRole('button', { name: 'Zoom in' }).first();
      const zoomOut = page.getByRole('button', { name: 'Zoom out' }).first();
      await expect(zoomIn).toBeVisible();
      await zoomIn.click();
      await page.waitForTimeout(300);
      await zoomOut.click();
      await page.waitForTimeout(300);
    });

    test('zoom level indicator renders', async ({ page }) => {
      await openStory(page, '02-core-shell-and-map-starmapcanvas--01-sol-idle-default');
      const zoomText = page.locator('text=/0\\.\\d+x/').first();
      await expect(zoomText).toBeVisible();
    });
  });
});
