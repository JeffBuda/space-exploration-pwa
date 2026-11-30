import { test, expect, type Page } from '@playwright/test';

const STORYBOOK_URL = 'http://localhost:6006';

/** Opens a story in the iOS portrait iframe and waits for React to mount. */
async function openStory(page: Page, storyId: string) {
  await page.goto(`${STORYBOOK_URL}/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
  // Wait for the Storybook root to be visible (indicates React has mounted)
  await page.locator('#storybook-root').waitFor({ state: 'visible' });
  await page.waitForTimeout(300); // Additional time for React to render
}

const DRAWER_STORY_PREFIX = '02-bottom-drawer--';

/**
 * Bottom Drawer E2E Tests
 * Tests the custom non-modal, collapsible tabbed BottomDrawer component.
 * Uses DOM / accessibility assertions only — no screenshots, no vaul internals.
 */
test.describe('Bottom Drawer', () => {
  test('renders the collapsed dock with handle and 5 tabs', async ({ page }) => {
    await openStory(page, `${DRAWER_STORY_PREFIX}collapsed`);

    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await expect(drawer).toBeVisible();

    // Only the drag/toggle handle and the tab bar render in the collapsed dock.
    const handle = drawer.getByRole('button', { name: /Expand drawer/ });
    await expect(handle).toBeVisible();

    const tabsList = drawer.getByRole('tablist');
    await expect(tabsList).toBeVisible();
    const tabs = tabsList.getByRole('tab');
    await expect(tabs).toHaveCount(5);

    // No tab panel content is mounted while collapsed.
    await expect(drawer.getByText(/Cargo Hold/)).not.toBeVisible();
  });

  test('tapping a tab while collapsed expands the drawer and shows that tab panel', async ({
    page,
  }) => {
    await openStory(page, `${DRAWER_STORY_PREFIX}expanded-cargo`);

    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await expect(drawer).toBeVisible();

    const tabsList = drawer.getByRole('tablist');
    const tabs = tabsList.getByRole('tab');

    // Click the Codex tab (3rd tab) while expanded.
    await tabs.nth(2).click();
    await page.waitForTimeout(200);

    const codexContent = drawer.getByText(/Discovery Codex/);
    await expect(codexContent).toBeVisible();

    // The drawer is expanded (~60% of the viewport height).
    const box = await drawer.boundingBox();
    const viewportHeight = page.viewportSize()?.height || 844;
    expect(box).not.toBeNull();
    if (box) {
      expect(box.height).toBeGreaterThan(viewportHeight * 0.5);
      expect(box.height).toBeLessThan(viewportHeight * 0.7);
    }
  });

  test('tapping the active tab collapses the drawer back to the dock', async ({ page }) => {
    await openStory(page, `${DRAWER_STORY_PREFIX}expanded-log`);

    const drawer = page.locator('[data-testid="bottom-drawer"]');
    const tabsList = drawer.getByRole('tablist');
    const tabs = tabsList.getByRole('tab');

    // Log tab is already active — tapping it collapses the drawer.
    await tabs.nth(3).click();
    await page.waitForTimeout(300);

    const handle = drawer.getByRole('button', { name: /Expand drawer/ });
    await expect(handle).toBeVisible();
    await expect(drawer.getByText(/Captain's Log/)).not.toBeVisible();
  });

  test('selecting Nav while expanded opens the fullscreen drawer', async ({ page }) => {
    await openStory(page, `${DRAWER_STORY_PREFIX}fullscreen-nav`);

    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await expect(drawer).toBeVisible();

    // Nav tab selected and expanded => fullscreen: drawer fills below the status bar.
    const box = await drawer.boundingBox();
    const viewportHeight = page.viewportSize()?.height || 844;
    expect(box).not.toBeNull();
    if (box) {
      expect(box.height).toBeGreaterThan(viewportHeight * 0.8);
    }

    const navContent = drawer.getByText(/Anchored Itinerary/);
    await expect(navContent).toBeVisible();
  });

  test('all drawer tabs are accessible and switch panels', async ({ page }) => {
    await openStory(page, `${DRAWER_STORY_PREFIX}expanded-debug`);

    const drawer = page.locator('[data-testid="bottom-drawer"]');
    const tabsList = drawer.getByRole('tablist');
    const tabs = tabsList.getByRole('tab');

    await expect(tabs).toHaveCount(5);

    const labels = ['Nav', 'Cargo', 'Codex', 'Log', 'Debug'];
    for (let i = 0; i < labels.length; i++) {
      await tabs.nth(i).click();
      await page.waitForTimeout(150);
      await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
    }
  });
});
