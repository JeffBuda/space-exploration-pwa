/**
 * Unmanned probe journeys (iPhone 14, 390x844).
 *
 * - Spaceport Market: buying a probe row spends whole Credits and bumps the HUD probe pill.
 * - Flight: a probe reaches its next system, runs out of range and retires; the
 *   report appears in the help slot above the action dock.
 * - Banner: the dismiss X is a 44x44 target, never overlaps the dock or drawer, and
 *   dismissing it restores the normal contextual help text.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { UAT_UNIVERSE, buildSeedState, nodeName } from './helpers/universe';
import { waitForDrawerSettled } from './helpers/drawer';

/** Real Playwright click (BT-5): hit-testing included, synthetic dispatch is not used for user journeys. */
async function tap(locator: Locator): Promise<void> {
  await locator.click();
}

async function box(page: Page, testId: string) {
  const b = await page.getByTestId(testId).boundingBox();
  if (!b) throw new Error(`${testId} has no bounding box`);
  return b;
}

function seed(overrides: Parameters<typeof buildSeedState>[0] = {}) {
  return buildSeedState({
    gamePhase: 'STAR_SYSTEM_HUB',
    credits: 1000,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: {},
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    ...overrides,
  });
}

/** A Recon probe one second from its first system with exactly that lane's range left. */
function almostThereProbe() {
  const lane = UAT_UNIVERSE.universeEdges.find((e) => e.sourceId === 'sol');
  if (!lane) throw new Error('generated Sol has no lane');
  return {
    lane,
    probe: {
      id: 'probe-e2e',
      tierId: 'recon' as const,
      direction: 'N' as const,
      originNodeId: 'sol',
      currentNodeId: 'sol',
      legToNodeId: lane.targetId,
      legEdgeId: lane.id,
      legDistanceLY: lane.distanceLY,
      legRemainingSeconds: 1,
      remainingRangeLY: lane.distanceLY,
      visitedNodeIds: ['sol'],
      discoveredCount: 0,
    },
  };
}

const NOTICE = {
  id: 'retired-e2e',
  tierId: 'survey' as const,
  direction: 'NE' as const,
  systemsRevealedCount: 3,
  lastSystemId: 'sol',
  lastSystemName: 'Kepler',
  reason: 'out_of_range' as const,
};

test.describe('Unmanned probes', () => {
  test('buying a probe in the Spaceport Market spends whole credits', async ({ page }) => {
    await seedGameRun(page, {
      state: seed({ gamePhase: 'SPACEPORT_MARKET' }),
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByRole('region', { name: 'Probe Bay' })).toHaveCount(0);
    const row = page.getByTestId('trade-row-RCN');
    await expect(row).toBeVisible();
    await tap(row);
    await tap(page.getByRole('button', { name: 'Buy 1 Recon Probe · 45 CR' }));
    await expect(row).toContainText('Held 1');
    await expect(page.getByTestId('hud-recon-probes')).toHaveText('1 recon');
    await expect(page.getByTestId('top-hud-bar')).toContainText('955');
  });

  test('a launched probe flies, runs out of range and reports in the help slot', async ({
    page,
  }) => {
    const { lane, probe } = almostThereProbe();
    await seedGameRun(page, {
      state: seed({ activeProbes: [probe] }),
      lastTimestampMs: Date.now(),
    });
    const bar = page.getByTestId('help-bar');
    await expect(bar).toContainText(
      `Recon Probe (N) lost contact at ${nodeName(lane.targetId)} after mapping 1 system.`,
      { timeout: 15_000 }
    );
  });

  test('the report banner clears the dock and drawer, and X restores the Next strip', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: seed({ latestRetiredProbeNotice: NOTICE }),
      lastTimestampMs: Date.now(),
    });
    const bar = page.getByTestId('help-bar');
    await expect(bar).toContainText(
      'Survey Probe (NE) lost contact at Kepler after mapping 3 systems.'
    );
    await waitForDrawerSettled(page);

    const close = page.getByRole('button', { name: 'Dismiss probe report' });
    const hit = await close.boundingBox();
    expect(hit?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(hit?.height ?? 0).toBeGreaterThanOrEqual(44);

    const help = await box(page, 'help-bar');
    const dock = await box(page, 'screen-action-dock');
    const drawer = await box(page, 'bottom-drawer');
    const main = await box(page, 'screen-main');
    expect(main.y + main.height, 'content above help slot').toBeLessThanOrEqual(help.y + 0.5);
    expect(help.y + help.height, 'help slot above dock').toBeLessThanOrEqual(dock.y + 0.5);
    expect(dock.y + dock.height, 'dock above drawer').toBeLessThanOrEqual(drawer.y + 0.5);
    expect(help.x).toBeGreaterThanOrEqual(0);
    expect(help.x + help.width).toBeLessThanOrEqual(390.5);

    await tap(close);
    await expect(close).toHaveCount(0);
    await expect(page.getByTestId('objective-strip')).toBeVisible();
  });
});
