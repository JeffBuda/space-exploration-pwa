/**
 * Phase 1-E E2E UAT (390×844):
 * - Comms -> Drones sub-tab: state filtering (Active, Traveling, At port, Faulted, All)
 *   and probe detail pane displaying strictly that probe's own emitted logs.
 * - Dismissible probe retirement notification banner (`X`).
 * - Comms -> Log `Probe` and `PythonVM` filters.
 * - In-game Full-Screen Editor toggle (>= 44×44px hitboxes, zero horizontal overflow,
 *   GameState untouched).
 */
import { expect, test, type Page } from '@playwright/test';
import { hubSeed, N1, N2 } from './helpers/phaseScenarios';
import { seedGameRun } from './helpers/seedIndexedDb';

const MIN_TOUCH_PX = 44;

const PROBE_SCRIPT = `from pybot.telemetry import remaining_range

def main():
    _left = remaining_range()
    return None
`;

const dronesSeed = {
  ...hubSeed,
  probes: { recon_mk1: 2, recon_mk2: 1, recon_mk3: 0 },
  activeProbes: [
    {
      id: 'probe-1-recon_mk1-N',
      seqId: 1,
      tierId: 'recon_mk1' as const,
      direction: 'N' as const,
      resolvedDirection: 'NE' as const,
      status: 'traveling' as const,
      originNodeId: 'sol',
      currentNodeId: 'sol',
      legToNodeId: N1,
      legEdgeId: 'sol-n1',
      legDistanceLY: 10,
      legRemainingSeconds: 600,
      remainingRangeLY: 36,
      maxRangeLY: 40,
      visitedNodeIds: ['sol'],
      discoveredCount: 1,
      bodiesScannedCount: 2,
      elementsCatalogedCount: 1,
      turnIndex: 1,
      scriptName: 'Alpha Recon',
      source: PROBE_SCRIPT,
      lastVerifiedSnapshot: PROBE_SCRIPT,
      memory: { tag: 'alpha' },
      rng: { words: [], index: 0 },
      fault: null,
      logs: [{ atSeconds: 15, level: 'info' as const, message: 'ALPHA_PROBE_EMITTED_LOG' }],
    },
    {
      id: 'probe-2-recon_mk2-E',
      seqId: 2,
      tierId: 'recon_mk2' as const,
      direction: 'E' as const,
      resolvedDirection: 'E' as const,
      status: 'faulted' as const,
      originNodeId: 'sol',
      currentNodeId: 'sol',
      legToNodeId: N2,
      legEdgeId: 'sol-n2',
      legDistanceLY: 12,
      legRemainingSeconds: 600,
      remainingRangeLY: 55,
      maxRangeLY: 65,
      visitedNodeIds: ['sol'],
      discoveredCount: 0,
      bodiesScannedCount: 0,
      elementsCatalogedCount: 0,
      turnIndex: 2,
      scriptName: 'Beta Recon',
      source: PROBE_SCRIPT,
      lastVerifiedSnapshot: PROBE_SCRIPT,
      memory: { tag: 'beta' },
      rng: { words: [], index: 0 },
      fault: {
        kind: 'ValueError',
        line: 3,
        col: 1,
        message: 'probe fault test',
        stack: [],
        memoryKeys: [],
      },
      logs: [{ atSeconds: 25, level: 'error' as const, message: 'BETA_PROBE_EMITTED_LOG' }],
    },
  ],
  latestRetiredProbeNotice: {
    id: 'retired-probe-99',
    tierId: 'recon_mk1' as const,
    direction: 'W' as const,
    resolvedDirection: 'W' as const,
    systemsRevealedCount: 3,
    bodiesScannedCount: 4,
    elementsCatalogedCount: 2,
    lastSystemId: N1,
    lastSystemName: 'Kepler',
    reason: 'out_of_range' as const,
  },
};

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe('Comms -> Drones, Retirement Banner, Log Filters & Full-Screen Editor (390×844)', () => {
  test('dismisses probe retirement banner, filters Drones, isolates per-probe logs, and toggles Full-Screen Editor without mutating GameState', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = trackErrors(page);
    await seedGameRun(page, { state: dronesSeed, lastTimestampMs: Date.now() });

    // 1. Dismissible probe retirement banner (`X`)
    const helpBar = page.getByTestId('help-bar');
    await expect(helpBar).toContainText(/Recon Probe Mk I \(W\) lost contact at Kepler/);
    const dismissBtn = helpBar.getByRole('button', { name: /Dismiss/i });
    const dismissBox = await dismissBtn.boundingBox();
    expect(dismissBox?.height ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
    await dismissBtn.click();
    await expect(page.getByText(/lost contact at Kepler/)).toHaveCount(0);

    // 2. Open Comms -> Drones sub-tab & filter states
    await page.getByRole('tab', { name: 'Comms' }).click();
    await page.getByRole('radio', { name: 'Drones', exact: true }).click();
    const dronesTab = page.getByTestId('drones-tab');
    await expect(dronesTab).toBeVisible();

    // Default Active filter shows traveling probe-1, hides faulted probe-2
    await expect(page.getByTestId('drone-row-probe-1-recon_mk1-N')).toBeVisible();
    await expect(page.getByTestId('drone-row-probe-2-recon_mk2-E')).toHaveCount(0);

    const filterSelect = dronesTab.getByLabel('Filter drones by state');
    await filterSelect.selectOption('at_port');
    await expect(page.getByTestId('drones-at-port-list')).toContainText('At port ×2');

    await filterSelect.selectOption('faulted');
    await expect(page.getByTestId('drone-row-probe-2-recon_mk2-E')).toBeVisible();

    await filterSelect.selectOption('active');
    await page.getByTestId('drone-row-probe-1-recon_mk1-N').click();

    // 3. Probe detail pane: strictly probe-1's own emitted logs + lazy CodeMirror editor
    const detail = page.getByTestId('probe-detail-pane');
    await expect(detail).toBeVisible();
    const logs = page.getByTestId('probe-detail-logs');
    await expect(logs).toContainText('ALPHA_PROBE_EMITTED_LOG');
    await expect(logs).not.toContainText('BETA_PROBE_EMITTED_LOG');
    await expect(detail.getByTestId('pybot-codemirror')).toBeVisible();

    // 4. In-game Full-Screen Editor toggle (>= 44px hitbox, zero overflow, GameState untouched)
    const creditsBefore = await page.getByTestId('hud-credits').textContent();
    const fsToggle = detail.getByTestId('pybot-fullscreen-toggle');
    const fsBox = await fsToggle.boundingBox();
    expect(fsBox?.width ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
    expect(fsBox?.height ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);

    await fsToggle.click();
    const overlay = page.getByTestId('pybot-fullscreen-overlay');
    await expect(overlay).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const exitBtn = overlay.getByTestId('pybot-fullscreen-toggle');
    const exitBox = await exitBtn.boundingBox();
    expect(exitBox?.height ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
    await exitBtn.click();
    await expect(overlay).toHaveCount(0);
    expect(await page.getByTestId('hud-credits').textContent()).toBe(creditsBefore);

    // 5. Comms -> Log: verify Probe and PythonVM filters
    await page.getByRole('radio', { name: 'Log', exact: true }).click();
    const logFilter = page.getByLabel('Filter by type');
    await logFilter.selectOption('probe');
    await expect(page.getByText(/Dismissed probe report/i)).toBeVisible();

    await logFilter.selectOption('pythonvm');
    await expect(page.getByTestId('pybot-vm-log')).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });
});
