import type { Locator, Page } from '@playwright/test';

/** The hub frames its own system at the deep tier; route planning needs the stars in view again. */
export async function zoomOutToSector(page: Page): Promise<void> {
  const canvas = page.getByTestId('star-map-canvas');
  for (let i = 0; i < 40; i += 1) {
    if ((await canvas.getAttribute('data-zoom-tier')) === 'sector') return;
    await canvas.getByRole('button', { name: 'Zoom out' }).click();
  }
  throw new Error('the map never zoomed out to the sector tier');
}

/** Centres the ship at the current zoom. A no-op when the ship button has nothing to re-centre. */
export async function recenterShip(page: Page): Promise<void> {
  const button = page.getByTestId('star-map-canvas').getByTestId('ship-focus-button');
  if ((await button.getAttribute('data-step')) === 'recenter') await button.click();
}

/** Render spacing puts far systems dozens of screens away at the sector tier, so allow many drags. */
const PAN_STEP_LIMIT = 80;

/** Drag the map, as a player does, until `target` sits inside the visible map area. */
export async function panIntoView(page: Page, target: Locator): Promise<void> {
  const viewport = page.getByTestId('star-map-viewport');
  for (let step = 0; step < PAN_STEP_LIMIT; step += 1) {
    const area = await viewport.boundingBox();
    const box = await target.boundingBox();
    if (!area || !box) throw new Error('map or target has no box');
    const dx = area.x + area.width / 2 - (box.x + box.width / 2);
    const dy = area.y + area.height / 2 - (box.y + box.height / 2);
    if (Math.abs(dx) < area.width / 4 && Math.abs(dy) < area.height / 4) return;
    const reachX = area.width * 0.8;
    const reachY = area.height * 0.8;
    const moveX = Math.max(-reachX, Math.min(reachX, dx));
    const moveY = Math.max(-reachY, Math.min(reachY, dy));
    const startX = area.x + area.width / 2 - moveX / 2;
    const startY = area.y + area.height / 2 - moveY / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + moveX, startY + moveY, { steps: 8 });
    await page.mouse.up();
  }
  throw new Error('could not pan the target into view');
}
