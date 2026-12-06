/**
 * Bottom drawer height toggle: chevron flips the open drawer between half and full
 * height (full = flush below TopHudBar). Geometry + ARIA only, no pixel snapshots.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { pressDrawerTab, waitForDrawerSettled, type DrawerTabName } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';

const TOLERANCE_PX = 3;

async function boxes(page: Page) {
  const hud = await page.getByTestId('top-hud-bar').boundingBox();
  const drawer = await page.getByTestId('bottom-drawer').boundingBox();
  const viewport = page.viewportSize();
  if (!hud || !drawer || !viewport) throw new Error('missing HUD/drawer/viewport box');
  return { hud, drawer, viewport };
}

async function expectFull(page: Page) {
  const { hud, drawer, viewport } = await boxes(page);
  expect(Math.abs(drawer.y - (hud.y + hud.height))).toBeLessThanOrEqual(TOLERANCE_PX);
  expect(Math.abs(drawer.y + drawer.height - viewport.height)).toBeLessThanOrEqual(TOLERANCE_PX);
  await expect(page.getByTestId('drawer-height-toggle')).toHaveAttribute(
    'data-drawer-height',
    'full'
  );
}

async function expectHalf(page: Page, fullHeight: number) {
  const { drawer, viewport } = await boxes(page);
  expect(Math.abs(drawer.height - fullHeight / 2)).toBeLessThanOrEqual(TOLERANCE_PX);
  expect(Math.abs(drawer.y + drawer.height - viewport.height)).toBeLessThanOrEqual(TOLERANCE_PX);
  await expect(page.getByTestId('drawer-height-toggle')).toHaveAttribute(
    'data-drawer-height',
    'half'
  );
}

async function toggle(page: Page) {
  await page.getByTestId('drawer-height-toggle').click();
  await waitForDrawerSettled(page);
}

async function expectHitboxes(page: Page) {
  for (const loc of [
    page.getByTestId('drawer-height-toggle'),
    page.getByRole('button', { name: 'Collapse drawer', exact: true }),
  ]) {
    const box = await loc.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
}

async function closeAndExpectCollapsed(page: Page) {
  await page.getByRole('button', { name: 'Collapse drawer', exact: true }).click();
  await waitForDrawerSettled(page);
  await expect(page.getByTestId('drawer-height-toggle')).toHaveCount(0);
}

async function openTab(page: Page, tab: DrawerTabName) {
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await pressDrawerTab(page, tab);
}

test.describe('drawer height toggle', () => {
  test('Nav opens full, chevron halves and restores it, X closes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await openTab(page, 'Nav');
    await expectFull(page);
    await expectHitboxes(page);
    const fullHeight = (await boxes(page)).drawer.height;
    await toggle(page);
    await expectHalf(page, fullHeight);
    await toggle(page);
    await expectFull(page);
    await closeAndExpectCollapsed(page);
    expect(errors).toEqual([]);
  });

  test('Cargo opens half, chevron expands to the HUD and restores, X closes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await openTab(page, 'Cargo');
    await expectHitboxes(page);
    const half = (await boxes(page)).drawer.height;
    await toggle(page);
    await expectFull(page);
    const fullHeight = (await boxes(page)).drawer.height;
    expect(Math.abs(half - fullHeight / 2)).toBeLessThanOrEqual(TOLERANCE_PX);
    await toggle(page);
    await expectHalf(page, fullHeight);
    await closeAndExpectCollapsed(page);
    expect(errors).toEqual([]);
  });
});
