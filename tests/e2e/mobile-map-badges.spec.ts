/**
 * Phone: the Star Map carries the same game state as the desktop one. Stars wear badges, a tapped
 * star's sheet lists what it carries, and the Help dialog explains every badge. The phone has no
 * ship status card. Geometry and ARIA only, no pixel snapshots.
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

test('a phone has no ship status card; the Help dialog carries the badge key', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('ship-status')).toHaveCount(0);
  await expect(page.getByTestId('map-badge-key')).toHaveCount(0);
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const legend = page.getByRole('dialog').getByRole('region', { name: 'Map badges legend' });
  await expect(legend.getByTestId('map-badge-key')).toContainText('Mining colony');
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

test('a neighbour carries its deliveries and bot, and its sheet lists them when expanded', async ({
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
  await neighbour.click();
  const sheet = page.getByRole('region', { name: `${nodeName(N1)} details` });
  await sheet.getByRole('button', { name: `Show details of ${nodeName(N1)}` }).click();
  const lines = sheet.getByTestId('map-badge-lines');
  await expect(lines).toContainText('Deliver Ada Okafor');
  await expect(lines).toContainText('Freighter mine');
});
