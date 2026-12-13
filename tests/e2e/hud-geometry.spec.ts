/**
 * WI-05: the Top HUD is two fixed-height rows. Its height must not change between phases
 * (nothing jumps when the screen changes) and neither the title nor the chips may overflow.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const WIDTHS = [390, 360] as const;
/** The install gate has no HUD at all. */
const HUD_HIDDEN_ON_PHONE = new Set(['INSTALL_GATE']);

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
      if (HUD_HIDDEN_ON_PHONE.has(scenario.name) || scenario.chrome === 'none') continue;
      await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
      await expect(page.getByTestId('hud-energy')).toBeVisible();
      const metrics = await hudMetrics(page);
      expect(metrics.clipped, `${scenario.name} clipped HUD text`).toEqual([]);
      expect(metrics.overflow, `${scenario.name} HUD overflow`).toBeLessThanOrEqual(0);
      heights.set(scenario.name, Math.round(metrics.height));
    }
    // 12 scenarios minus the install gate and the chromeless Jammer.
    expect(heights.size).toBeGreaterThanOrEqual(10);
    expect(new Set(heights.values()).size, JSON.stringify([...heights])).toBe(1);
  });
}

test('the HUD menu button is a 44px target reachable from every phase but the install gate', async ({
  page,
}) => {
  for (const scenario of PHASE_SCENARIOS) {
    // Chromeless play has no HUD and no menu button by design.
    if (scenario.chrome === 'none') continue;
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
