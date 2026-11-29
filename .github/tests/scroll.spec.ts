import { test, expect } from '@playwright/test';

const STORY_SOL_IDLE = '02-core-shell-and-map-starmapcanvas--01-sol-idle-default';
const STORY_MULTI_HOP = '02-core-shell-and-map-starmapcanvas--03-multi-hop-itinerary';

/** Navigate to a Storybook iframe story and wait for the canvas to mount. */
async function gotoStory(page: import('@playwright/test').Page, storyId: string) {
  await page.goto(`http://127.0.0.1:6006/iframe.html?id=${storyId}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForSelector('[data-testid="star-map-canvas"]', {
    state: 'visible',
    timeout: 30000,
  });
}

/** Count hyperlane lines that are currently rendered as active (solid, thick). */
async function countActiveEdges(page: import('@playwright/test').Page): Promise<number> {
  return page.locator('[data-testid^="route-edge-"] line[stroke-width="2.5"]').count();
}

test.describe('Star Map scrolling', () => {
  test.beforeEach(async ({ page }) => {
    await gotoStory(page, STORY_SOL_IDLE);
  });

  test('auto-fit shows entire cluster within viewport', async ({ page }) => {
    const canvas = page.locator('[data-testid="star-map-canvas"]');
    await expect(canvas).toBeVisible();

    // All 7 star nodes should be rendered and reachable
    const nodeButtons = page.locator('[role="button"]');
    await expect(nodeButtons).toHaveCount(7);

    // Each node's bounding box should be within the viewport
    const box = await canvas.boundingBox();
    for (const node of await nodeButtons.all()) {
      const nbox = await node.boundingBox();
      expect(nbox).not.toBeNull();
      if (box && nbox) {
        expect(nbox.x).toBeGreaterThanOrEqual(box.x);
        expect(nbox.y).toBeGreaterThanOrEqual(box.y);
        expect(nbox.x + nbox.width).toBeLessThanOrEqual(box.x + box.width);
        expect(nbox.y + nbox.height).toBeLessThanOrEqual(box.y + box.height);
      }
    }
  });

  test('selecting a node updates the current-location marker', async ({ page }) => {
    // Sol starts as current location
    await expect(page.locator('[aria-label="Sol (Current Location)"]')).toBeVisible();

    // Click Proxima Centauri to select it into the route
    await page.locator('[aria-label="Proxima Centauri"]').click();

    // Proxima should now be marked as current location
    await expect(page.locator('[aria-label="Proxima Centauri (Current Location)"]')).toBeVisible();
  });

  test('vertical pan moves the map', async ({ page }) => {
    const canvas = page.locator('[data-testid="star-map-canvas"]');
    // Top-level pan group (direct child of svg), not the nested node groups
    const svgGroup = page.locator('svg > g[transform]');

    const transformBefore = await svgGroup.getAttribute('transform');
    expect(transformBefore).toBeTruthy();

    // Drag vertically downward from center of canvas to pan map up
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;

    const startX = box.x + box.width / 2;
    const startY = box.y + box.height / 4;
    const endY = box.y + (3 * box.height) / 4;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX, endY, { steps: 5 });
    await page.mouse.up();

    const transformAfter = await svgGroup.getAttribute('transform');
    expect(transformAfter).not.toBe(transformBefore);
  });

  test('wheel zoom changes scale', async ({ page }) => {
    const canvas = page.locator('[data-testid="star-map-canvas"]');
    const svgGroup = page.locator('svg > g[transform]');

    const transformBefore = await svgGroup.getAttribute('transform');

    // Dispatch a wheel event on the canvas to zoom in (negative deltaY).
    await canvas.dispatchEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });

    const transformAfter = await svgGroup.getAttribute('transform');
    expect(transformAfter).not.toBe(transformBefore);
  });

  test('itinerary list renders a visible scroll region', async ({ page }) => {
    // Navigate to the multi-hop story so legs are rendered inside ScrollableList
    await gotoStory(page, STORY_MULTI_HOP);

    const list = page.locator('[data-testid="scrollable-list"]').first();
    await expect(list).toBeVisible();
    // Always-visible scrollbar cue
    await expect(list).toHaveClass(/scrollbar-visible/);
    await expect(list).toHaveClass(/overflow-y-scroll/);
  });
});

test.describe('Star Map routing', () => {
  test('only consecutive route hops render as active edges (no phantom edges)', async ({
    page,
  }) => {
    // Multi-hop story: sol → proxima → kepler (2 consecutive hops)
    await gotoStory(page, STORY_MULTI_HOP);

    await expect(page.locator('[role="button"]')).toHaveCount(7);
    // Exactly 2 active hyperlanes for a 3-node chain
    await expect.poll(() => countActiveEdges(page)).toBe(2);

    // Extend the route by tapping Epsilon Eridani (kepler → epsilon is an edge).
    await page.locator('[aria-label="Epsilon Eridani"]').click();

    // Epsilon is appended at the END of the itinerary (never inserted mid-route),
    // and exactly 3 consecutive active edges result.
    await expect(page.getByTestId('scrollable-list').getByText('Epsilon Eridani')).toBeVisible();
    await expect.poll(() => countActiveEdges(page)).toBe(3);

    // The itinerary order must be sol → proxima → kepler → epsilon (epsilon last).
    const itineraryLabels = await page
      .locator('[aria-label^="Remove "]')
      .evaluateAll((els) =>
        els.map((e) => (e.getAttribute('aria-label') ?? '').replace('Remove ', ''))
      );
    expect(itineraryLabels).toEqual(['Proxima Centauri', 'Kepler-186', 'Epsilon Eridani']);

    // The non-consecutive sol↔epsilon hyperlane must NOT be active.
    const solEpsilon = await page
      .locator(
        '[data-testid="route-edge-sol-epsilon"] line, [data-testid="route-edge-epsilon-sol"] line'
      )
      .first()
      .getAttribute('stroke-width');
    expect(solEpsilon).not.toBe('2.5');
  });

  test('tapping the tail node pops it and reduces active edges', async ({ page }) => {
    await gotoStory(page, STORY_MULTI_HOP);

    await expect(page.locator('[role="button"]')).toHaveCount(7);
    await expect.poll(() => countActiveEdges(page)).toBe(2);

    // Kepler-186 is the tail and thus the current location in this story.
    // Tap it to pop it → chain becomes sol → proxima (1 hop).
    await page.locator('[aria-label="Kepler-186 (Current Location)"]').click();

    await expect.poll(() => countActiveEdges(page)).toBe(1);
  });

  test('clicking the X removes that node and all nodes after it', async ({ page }) => {
    await gotoStory(page, STORY_MULTI_HOP);

    await expect(page.locator('[role="button"]')).toHaveCount(7);
    await expect.poll(() => countActiveEdges(page)).toBe(2);

    // Click the X on the Proxima Centauri itinerary row (leg index 0).
    // This should remove Proxima Centauri and everything after it → route [sol].
    await page.locator('[aria-label="Remove Proxima Centauri"]').click();

    await expect.poll(() => countActiveEdges(page)).toBe(0);

    // The itinerary should be back to the empty state.
    await expect(page.getByText(/Tap any star node on the map/)).toBeVisible();
  });

  test('clicking an X mid-route shortens the active edges', async ({ page }) => {
    await gotoStory(page, STORY_MULTI_HOP);

    await expect.poll(() => countActiveEdges(page)).toBe(2);

    // Click the X on Kepler-186 (leg index 1) → remove Kepler-186 → [sol, proxima].
    await page.locator('[aria-label="Remove Kepler-186"]').click();

    await expect.poll(() => countActiveEdges(page)).toBe(1);
  });
});
