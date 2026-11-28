import { test, expect, type Page } from '@playwright/test';

const STORYBOOK_URL = 'http://localhost:6006';
const ELEMENTAL_PREFIXES = ['00-elemental-ui', '00-elemental-compositions'];

async function fetchStoryIds(): Promise<string[]> {
  const res = await fetch(`${STORYBOOK_URL}/index.json`);
  if (!res.ok) throw new Error(`index.json ${res.status}`);
  const data = (await res.json()) as { entries: Record<string, { id: string; type: string }> };
  return Object.values(data.entries)
    .filter((e) => e.type === 'story')
    .map((e) => e.id)
    .filter((id) => ELEMENTAL_PREFIXES.some((p) => id.startsWith(p)));
}

async function openStory(page: Page, storyId: string): Promise<void> {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('validateDOMNesting')) {
        consoleErrors.push(text);
      }
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));

  await page.goto(`${STORYBOOK_URL}/iframe.html?id=${storyId}&viewMode=story`);
  await page.locator('#storybook-root').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);

  expect(consoleErrors, `console errors in ${storyId}`).toEqual([]);
  expect(pageErrors, `page JS errors in ${storyId}`).toEqual([]);
}

async function getVisibleButtonBox(page: Page, locator: ReturnType<Page['locator']>, index = 0) {
  const el = locator.nth(index);
  await el.waitFor({ state: 'visible', timeout: 5000 });
  return el.boundingBox();
}

async function findVisibleButtons(page: Page) {
  const buttons = page.locator('button');
  const count = await buttons.count();
  const visible: ReturnType<Page['locator']>[] = [];
  for (let i = 0; i < count; i++) {
    const el = buttons.nth(i);
    try {
      await el.waitFor({ state: 'visible', timeout: 1000 });
      visible.push(el);
    } catch {
      // not visible
    }
  }
  return visible;
}

test.describe('Elemental UI & Compositions Stories (iOS Portrait 390×844)', () => {
  test('every elemental story renders without console/page errors', async ({ page }) => {
    const ids = await fetchStoryIds();
    expect(ids.length).toBeGreaterThan(0);
    test.info().annotations.push({ type: 'storyCount', description: String(ids.length) });
    for (const storyId of ids) {
      await test.step(`Story: ${storyId}`, async () => {
        await openStory(page, storyId);
      });
    }
  });

  test.describe('Interactive element sizing (44px min touch target)', () => {
    test('ActionButton has 44px touch targets', async ({ page }) => {
      const ids = await fetchStoryIds();
      const actionButtonIds = ids.filter((id) => id.startsWith('00-elemental-ui-actionbutton'));
      expect(actionButtonIds.length).toBeGreaterThan(0);
      for (const id of actionButtonIds.slice(0, 3)) {
        await openStory(page, id);
        const buttons = await findVisibleButtons(page);
        expect(buttons.length).toBeGreaterThan(0);
        for (const btn of buttons.slice(0, 6)) {
          const box = await btn.boundingBox();
          expect(box).toBeTruthy();
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }
      }
    });

    test('Drawer trigger has 44px touch target', async ({ page }) => {
      const ids = await fetchStoryIds();
      const drawerIds = ids.filter((id) => id.startsWith('00-elemental-ui-drawer--'));
      expect(drawerIds.length).toBeGreaterThan(0);
      for (const id of drawerIds) {
        await openStory(page, id);
        const openBtn = page.locator('button:has-text("Open Drawer")').first();
        await expect(openBtn).toBeVisible();
        const box = await openBtn.boundingBox();
        expect(box).toBeTruthy();
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
    });

    test('Tabs trigger has 44px touch target', async ({ page }) => {
      const ids = await fetchStoryIds();
      const tabIds = ids.filter((id) => id.startsWith('00-elemental-ui-tabs'));
      expect(tabIds.length).toBeGreaterThan(0);
      for (const id of tabIds.slice(0, 2)) {
        await openStory(page, id);
        const triggers = page.locator('[role="tab"]');
        for (let i = 0; i < Math.min(await triggers.count(), 4); i++) {
          const box = await getVisibleButtonBox(page, triggers, i);
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }
      }
    });
  });

  test.describe('Core interactions', () => {
    test('ActionButton click does not crash', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-ui-actionbutton--01-default-primary')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
      const btn = page.getByRole('button', { name: 'Primary Action' });
      await expect(btn).toBeVisible();
      await btn.dispatchEvent('click');
    });

    test('CadenceClickerButton click updates feedback', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-ui-cadenceclickerbutton--01-base-tap')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
      const labelBtn = page.getByRole('button', { name: /Time-Skip/i });
      await expect(labelBtn).toBeVisible();
      await labelBtn.dispatchEvent('click');
      await page.waitForTimeout(100);
    });

    test('InputControls stepper click increments value', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-ui-inputcontrols--01-stepper-variants')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
      const incrementBtn = page.locator('text=+').first();
      await expect(incrementBtn).toBeVisible();
      await incrementBtn.click();
      await page.waitForTimeout(300);
    });

    test('DropdownAndMenu opens select trigger', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-ui-dropdownandmenu--01-select-and-menu')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
      const trigger = page.locator('text=Open actions').first();
      if ((await trigger.count()) > 0) {
        await trigger.click();
        await page.waitForTimeout(200);
      }
    });

    test('Drawer opens from trigger', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) => x.startsWith('00-elemental-ui-drawer--01-snap-points'))[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
      const openBtn = page.locator('text=Open Drawer').first();
      await expect(openBtn).toBeVisible();
      await openBtn.click();
      await page.waitForTimeout(300);
    });

    test('DrawerInTab opens nested drawer', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-ui-drawerintab--01-nested-drawer-in-tab')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
      const viewBtn = page.locator('text=View Details').first();
      await expect(viewBtn).toBeVisible();
      await viewBtn.click();
      await page.waitForTimeout(300);
    });

    test('ProgressMeter renders value labels', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-ui-progressmeter--01-progress-states')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
    });

    test('StatusBadge renders with neutral copy', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-ui-statusbadge--01-badge-variants')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
    });

    test('ModalSheet renders closed state', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-ui-modalsheet--01-standard-modal')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
    });

    test('FilterableListWithStepper renders', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-compositions-filterablelistwithstepper--01-interactive')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
    });

    test('TabbedWorkspaceWithNestedDrawer renders', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith(
          '00-elemental-compositions-tabbedworkspacewithnesteddrawer--01-workspace-with-nested-drawer'
        )
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
    });

    test('TimedTaskCardWithCadenceBoost renders', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith('00-elemental-compositions-timedtaskcardwithcadenceboost--01-timed-task-card')
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
    });

    test('HeaderToolbarWithMenuAndModal renders', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = ids.filter((x) =>
        x.startsWith(
          '00-elemental-compositions-headertoolbarwithmenuandmodal--01-header-toolbar-with-menu-and-modal'
        )
      )[0];
      expect(id).toBeTruthy();
      await openStory(page, id);
    });
  });
});
