/**
 * WI-11: only earned pirate intel reaches the Star Map. A lane in `knownPirateEdgeIds` is drawn
 * red and named "Pirated lane"; no other lane is, whatever the seed says, and the intel
 * survives a reload.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { pressDrawerTab } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';
import { UAT_UNIVERSE } from './helpers/universe';

const SOL_LANE = UAT_UNIVERSE.universeEdges.find(
  (e) => e.sourceId === 'sol' || e.targetId === 'sol'
);

test('a lane the player knows is pirated is drawn red, and only that lane', async ({ page }) => {
  if (!SOL_LANE) throw new Error('generated Sol has no lane');
  await seedGameRun(page, {
    state: { ...hubSeed, knownPirateEdgeIds: [SOL_LANE.id], knownClearEdgeIds: [] },
    lastTimestampMs: Date.now(),
  });
  await pressDrawerTab(page, 'Map');
  const marked = page.locator('[data-testid^="route-edge-"][data-pirated="true"]');
  await expect(marked).toHaveCount(1);
  await expect(marked.locator('title')).toHaveText('Pirated lane');

  await page.reload();
  await pressDrawerTab(page, 'Map');
  await expect(marked).toHaveCount(1);
});

test('no lane is drawn pirated before the player learns of one', async ({ page }) => {
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await pressDrawerTab(page, 'Map');
  await expect(page.getByTestId('star-map-canvas')).toBeVisible();
  await expect(page.locator('[data-pirated="true"]')).toHaveCount(0);
});
