/**
 * AutoBot Phase 1: while a charter runs, the Star Map viewport carries the AutoBot pill at its
 * top — mode, objective/progress and the latest reason — with a 44px Pause/Resume button that
 * never overlaps the map toolbar. The page logs no console or page errors.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { pressDrawerTab } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';

const MIN_TOUCH_PX = 44;

const activeSeed = {
  ...hubSeed,
  autobot: {
    ...hubSeed.autobot,
    mode: 'ACTIVE' as const,
    objective: 'SURVEY_SYSTEMS' as const,
    targetSystemCount: 3,
    statusReason: 'Surveying known systems',
    // A body scan would open the Scan minigame, which takes the whole screen and hides the map.
    orders: { ...hubSeed.autobot.orders, scanBodies: false },
  },
};

/** The Nav drawer's map: a charter in transit also shows a transit map, so the spec scopes to this one. */
const navMap = (page: Page) => page.getByTestId('nav-scroll-area');

async function openMapWithAutobot(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await seedGameRun(page, { state: activeSeed, lastTimestampMs: Date.now() });
  await pressDrawerTab(page, 'Nav');
  await expect(navMap(page).getByTestId('star-map-canvas')).toBeVisible();
  return errors;
}

test.describe('AutoBot pill (iOS portrait 390x844)', () => {
  test('shows AUTOBOT ACTIVE over the viewport with a 44px Pause button clear of the toolbar', async ({
    page,
  }) => {
    const errors = await openMapWithAutobot(page);
    const pill = navMap(page).getByTestId('autobot-pill');
    await expect(pill).toBeVisible();
    await expect(pill).toContainText('AUTOBOT ACTIVE');
    await expect(pill).toContainText('Survey systems');

    const viewportLocator = navMap(page).getByTestId('star-map-viewport');
    await expect(viewportLocator).toBeVisible();
    const viewport = await viewportLocator.boundingBox();
    if (!viewport) throw new Error('missing viewport box');
    // AutoBot steps on its tick, so boxes can be mid-render; poll for each one.
    interface Box {
      x: number;
      y: number;
      width: number;
      height: number;
    }
    const boxOf = async (locate: () => Promise<Box | null>): Promise<Box> => {
      let found: Box | null = null;
      await expect
        .poll(async () => {
          found = await locate();
          return found !== null;
        })
        .toBe(true);
      if (!found) throw new Error('missing bounding box');
      return found;
    };
    const pillBox = await boxOf(() => pill.boundingBox());
    expect(pillBox.y).toBeGreaterThanOrEqual(viewport.y);
    expect(pillBox.x + pillBox.width).toBeLessThanOrEqual(390);

    const canvas = navMap(page).getByTestId('star-map-canvas');
    for (const name of ['Edit Route', 'Zoom in', 'Re-center Ship']) {
      const box = await boxOf(() =>
        canvas.getByRole('button', { name, exact: true }).boundingBox()
      );
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.y + 0.5);
      expect(pillBox.y).toBeGreaterThanOrEqual(box.y + box.height - 0.5);
    }

    const pause = pill.getByRole('button', { name: 'Pause AutoBot' });
    await expect(pause).toBeVisible();
    // AutoBot steps on its tick, so the button node can be mid-render; poll for its box.
    await expect
      .poll(async () => (await pause.boundingBox())?.width ?? 0)
      .toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
    await expect
      .poll(async () => (await pause.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);

    expect(errors).toEqual([]);
  });

  test('Pause flips the pill to AUTOBOT PAUSED with Resume, and back', async ({ page }) => {
    const errors = await openMapWithAutobot(page);
    const pill = navMap(page).getByTestId('autobot-pill');
    await pill.getByRole('button', { name: 'Pause AutoBot' }).click();
    await expect(pill).toContainText('AUTOBOT PAUSED');
    await pill.getByRole('button', { name: 'Resume AutoBot' }).click();
    await expect(pill).toContainText('AUTOBOT ACTIVE');
    expect(errors).toEqual([]);
  });
});
