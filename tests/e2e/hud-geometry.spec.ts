/**
 * WI-05: the Top HUD is two fixed-height rows. Its height must not change between phases
 * (nothing jumps when the screen changes) and neither the title nor the chips may overflow.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const WIDTHS = [390, 360] as const;
/** The landing mini game hides the HUD on phone widths to keep vertical room. */
const HUD_HIDDEN_ON_PHONE = new Set(['INSTALL_GATE', 'LANDING_APPROACH']);

async function hudMetrics(page: Page) {
  return page.getByTestId('top-hud-bar').evaluate((hud) => {
    const clipped = [
      ...hud.querySelectorAll('h1, [data-testid="hud-credits"], [data-testid="hud-energy"]'),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent);
    return {
      height: hud.getBoundingClientRect().height,
      clipped,
      overflow: hud.scrollWidth - hud.clientWidth,
    };
  });
}

for (const width of WIDTHS) {
  test(`HUD height is identical in every phase and nothing overflows at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const heights = new Map<string, number>();
    for (const scenario of PHASE_SCENARIOS) {
      if (HUD_HIDDEN_ON_PHONE.has(scenario.name)) continue;
      await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
      await expect(page.getByTestId('hud-energy')).toBeVisible();
      const metrics = await hudMetrics(page);
      expect(metrics.clipped, `${scenario.name} clipped HUD text`).toEqual([]);
      expect(metrics.overflow, `${scenario.name} HUD overflow`).toBeLessThanOrEqual(0);
      heights.set(scenario.name, Math.round(metrics.height));
    }
    expect(heights.size).toBeGreaterThan(10);
    expect(new Set(heights.values()).size, JSON.stringify([...heights])).toBe(1);
  });
}

test('the HUD menu button is a 44px target reachable from every phase but the install gate and the landing descent', async ({
  page,
}) => {
  for (const scenario of PHASE_SCENARIOS) {
    if (scenario.name === 'LANDING_APPROACH') continue;
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    const more = page.getByRole('button', { name: 'More options', exact: true });
    await expect(more).toBeVisible();
    await expect
      .poll(async () => (await more.boundingBox())?.width, { message: `${scenario.name} width` })
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await more.boundingBox())?.height, { message: `${scenario.name} height` })
      .toBeGreaterThanOrEqual(44);
  }
});

test('the landing descent hides the HUD on phone widths', async ({ page }) => {
  const scenario = PHASE_SCENARIOS.find(({ name }) => name === 'LANDING_APPROACH');
  if (!scenario) throw new Error('LANDING_APPROACH scenario missing');
  await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
  await expect(page.getByRole('button', { name: /Land \/ Accelerate Descent/ })).toBeVisible();
  await expect(page.getByTestId('top-hud-bar')).toHaveCount(0);
});
