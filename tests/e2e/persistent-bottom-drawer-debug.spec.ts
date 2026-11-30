import { test, expect, type Page } from '@playwright/test';

const STORYBOOK_URL = 'http://localhost:6006';

/** Opens a story in the iOS portrait iframe and waits for React to mount. */
async function openStory(page: Page, storyId: string) {
  await page.goto(`${STORYBOOK_URL}/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
  await page.locator('#storybook-root').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
}

test.describe('Bottom Drawer - Debug', () => {
  test('debug: check what drawer elements are rendered', async ({ page }) => {
    await openStory(page, '02-bottom-drawer--collapsed');

    await page.waitForTimeout(1000);

    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await expect(drawer).toBeVisible();

    const handle = drawer.getByRole('button', { name: /Expand drawer/ });
    await expect(handle).toBeVisible();

    const tabsList = drawer.getByRole('tablist');
    await expect(tabsList).toBeVisible();
    await expect(tabsList.getByRole('tab')).toHaveCount(5);
  });

  test('debug: check iframe body structure', async ({ page }) => {
    await openStory(page, '02-bottom-drawer--expanded-cargo');

    await page.waitForTimeout(1000);

    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await expect(drawer).toBeVisible();

    const bodyHTML = await page.evaluate(() => document.body.innerHTML);
    expect(bodyHTML.length).toBeGreaterThan(0);
    expect(bodyHTML).not.toContain('vaul');
  });
});
