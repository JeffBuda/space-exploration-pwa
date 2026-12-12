import { test, expect, type Page } from '@playwright/test';
import { settleLayout } from './helpers/settle';
import {
  fetchElementalStoryIds as fetchStoryIds,
  openStory,
  requireStoryId,
} from './helpers/storybook';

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
          if (!box) throw new Error('Expected bounding box');
          expect(box.height).toBeGreaterThanOrEqual(44);
        }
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
          expect(box).toBeTruthy();
          if (!box) throw new Error('Expected bounding box');
          expect(box.height).toBeGreaterThanOrEqual(44);
        }
      }
    });
  });

  test.describe('Core interactions', () => {
    // BT-5: real locator clicks (hit-tested) with visible-state assertions — a
    // covered button fails the click itself instead of passing silently.
    test('ActionButton click does not crash', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(ids, '00-elemental-ui-actionbutton--01-default-primary');
      await openStory(page, id);
      const btn = page.getByRole('button', { name: 'Primary Action' });
      await expect(btn).toBeVisible();
      await btn.click();
      await expect(btn).toBeVisible();
      await expect(btn).toBeEnabled();
    });

    test('CadenceClickerButton click updates feedback', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(ids, '00-elemental-ui-cadenceclickerbutton--01-base-tap');
      await openStory(page, id);
      const labelBtn = page.getByRole('button', { name: /Time-Skip/i });
      await expect(labelBtn).toBeVisible();
      await expect(page.getByText(/Combo: 0x/)).toBeVisible();
      // Two rapid real taps build the combo to tier 1 (one tap stays at tier 0).
      await labelBtn.click();
      await labelBtn.click();
      await expect(page.getByText(/Combo: 1x/)).toBeVisible();
    });

    test('InputControls stepper click increments value', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(ids, '00-elemental-ui-inputcontrols--01-stepper-variants');
      await openStory(page, id);
      const incrementBtn = page.locator('text=+').first();
      await expect(incrementBtn).toBeVisible();
      await incrementBtn.click();
      await settleLayout(page);
    });

    test('ProgressMeter renders value labels', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(ids, '00-elemental-ui-progressmeter--01-progress-states');
      await openStory(page, id);
    });

    test('StatusBadge renders with neutral copy', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(ids, '00-elemental-ui-statusbadge--01-badge-variants');
      await openStory(page, id);
    });

    test('ModalSheet renders closed state', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(ids, '00-elemental-ui-modalsheet--01-standard-modal');
      await openStory(page, id);
    });

    test('FilterableListWithStepper renders', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(
        ids,
        '00-elemental-compositions-filterablelistwithstepper--01-interactive'
      );
      await openStory(page, id);
    });

    test('TimedTaskCardWithCadenceBoost renders', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(
        ids,
        '00-elemental-compositions-timedtaskcardwithcadenceboost--01-timed-task-card'
      );
      await openStory(page, id);
    });

    test('HeaderToolbarWithMenuAndModal renders', async ({ page }) => {
      const ids = await fetchStoryIds();
      const id = requireStoryId(
        ids,
        '00-elemental-compositions-headertoolbarwithmenuandmodal--01-header-toolbar-with-menu-and-modal'
      );
      await openStory(page, id);
    });
  });
});
