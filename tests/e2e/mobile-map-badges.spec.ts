/**
 * Phone: the Star Map carries the same game state as the desktop one. Stars wear badges, the
 * ship status card sits over the map collapsed to one line (a 44px target), and opening it
 * explains the badges. The Edit / View switch and one-hop-per-tap charting are unchanged.
 * Geometry and ARIA only, no pixel snapshots.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { settleLayout } from './helpers/settle';
import { N1 } from './helpers/phaseScenarios';
import { badgeSeed } from './helpers/badgeScenario';
import { panIntoView, zoomOutToSector } from './helpers/mapView';
import { nodeName } from './helpers/universe';

async function open(page: Page) {
  await seedGameRun(page, { state: badgeSeed(), lastTimestampMs: Date.now() });
  await expect(page.getByTestId('star-map-canvas')).toBeVisible();
  await settleLayout(page);
}

test('the ship status card opens collapsed with a 44px toggle and expands in place', async ({
  page,
}) => {
  await open(page);
  const card = page.getByTestId('ship-status');
  await expect(card).toContainText('In star system');
  await expect(card).not.toContainText('Click any known star');
  const toggle = card.getByRole('button', { name: 'Show ship status details' });
  const box = await toggle.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await toggle.click();
  await expect(card).toContainText('Click any known star');
  await expect(page.getByTestId('map-badge-key')).toContainText('Mining colony');
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
});

test('the ship star wears its colony and freighter badges', async ({ page }) => {
  await open(page);
  await expect(
    page.getByRole('button', { name: /^Sol \(Current Location\)/ })
  ).toHaveAccessibleDescription('1 colony, 1 freighter to breach');
  const scene = page.getByTestId('star-map-scene');
  await expect(scene.getByTestId('map-badge-colony')).toBeVisible();
  await expect(scene.getByTestId('map-badge-freighter')).toBeVisible();
});

test('a neighbour carries its deliveries and bot, and View lists them in the telemetry card', async ({
  page,
}) => {
  await open(page);
  await zoomOutToSector(page);
  await settleLayout(page);
  const neighbour = page.getByRole('button', { name: new RegExp(`^${nodeName(N1)}`) });
  await panIntoView(page, neighbour);
  const scene = page.getByTestId('star-map-scene');
  await expect(scene.getByTestId('map-badge-delivery')).toBeVisible();
  await expect(scene.getByTestId('map-badge-bot')).toBeVisible();
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await neighbour.click();
  const lines = page.getByTestId('system-info-peek').getByTestId('map-badge-lines');
  await expect(lines).toContainText('Deliver Ada Okafor');
  await expect(lines).toContainText('Freighter mine');
});
