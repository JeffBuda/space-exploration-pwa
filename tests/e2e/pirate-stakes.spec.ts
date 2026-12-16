/**
 * WI-12c: the ambush states what losing costs before the player tunes anything, and the loss
 * screen says the lane is now marked and what to do next, with no zero rows.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';
import { UAT_UNIVERSE } from './helpers/universe';

const scenario = (name: string) => {
  const found = PHASE_SCENARIOS.find((s) => s.name === name);
  if (!found) throw new Error(`no ${name} scenario`);
  return found.state;
};
const LANE = UAT_UNIVERSE.universeEdges.find((e) => e.sourceId === 'sol' || e.targetId === 'sol');

test.describe('Ambush stakes (iOS portrait 390x844)', () => {
  test('a loaded hold states the toll up front', async ({ page }) => {
    await seedGameRun(page, {
      state: { ...scenario('MINIGAME'), cargo: { Au: 4, Fe: 10 } },
      lastTimestampMs: Date.now(),
    });
    // The stakes line opens the run, on Instructions, before Play starts the clock.
    await expect(page.getByText('Pirate Interception!')).toBeVisible();
    await expect(page.getByText('Lose 2 × Gold — half of your most valuable stack')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start Jamming', exact: true })).toBeVisible();
  });

  test('an empty hold states the energy penalty up front', async ({ page }) => {
    await seedGameRun(page, {
      state: { ...scenario('MINIGAME'), cargo: {} },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('Empty hold: −5 EN')).toBeVisible();
  });

  test('the loss screen marks the lane, names the next step and hides zero rows', async ({
    page,
  }) => {
    if (!LANE) throw new Error('generated Sol has no lane');
    await seedGameRun(page, {
      state: {
        ...scenario('PIRATE_LOSS'),
        cargo: { Au: 4 },
        activeHop: {
          fromNodeId: 'sol',
          toNodeId: LANE.sourceId === 'sol' ? LANE.targetId : LANE.sourceId,
          remainingSeconds: 120,
          energyCost: 3,
        },
        knownPirateEdgeIds: [LANE.id],
        knownClearEdgeIds: [],
      },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText(/is now marked ☠ on your chart/)).toBeVisible();
    await expect(page.getByText(/^Next:/)).toBeVisible();
    await expect(page.getByText(/-0 EN/)).toHaveCount(0);
    await expect(page.getByText('Thrust Damage')).toHaveCount(0);
  });
});
