/**
 * WI-05: the Top HUD is two fixed-height rows. Its height must not change between phases
 * (nothing jumps when the screen changes) and nothing may overflow; only the title may end in an
 * ellipsis, and it must keep a readable stub.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const WIDTHS = [390, 360] as const;
/** The install gate has no Top HUD, but keeps the slim Help pill row. */
const HUD_HIDDEN_ON_PHONE = new Set(['INSTALL_GATE']);

async function hudMetrics(page: Page) {
  return page.getByTestId('top-hud-bar').evaluate((hud) => {
    const clipped = [
      ...hud.querySelectorAll('[data-testid="hud-credits"], [data-testid="hud-energy"]'),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent);
    // The title may end in an ellipsis (a long "Traveling A → B"), but it keeps a readable stub
    // and is never overlapped by what follows it in its row.
    const title = hud.querySelector('h1')?.getBoundingClientRect();
    const neighbours = [...(hud.querySelector('h1')?.parentElement?.children ?? [])]
      .slice(1)
      .flatMap((el) => (getComputedStyle(el).display === 'contents' ? [...el.children] : [el]))
      .map((el) => el.getBoundingClientRect())
      .filter((rect) => rect.width > 0);
    const titleOverlap = title ? title.right - Math.min(...neighbours.map((rect) => rect.left)) : 0;
    return {
      height: hud.getBoundingClientRect().height,
      clipped,
      overflow: hud.scrollWidth - hud.clientWidth,
      titleWidth: title?.width ?? 0,
      titleOverlap,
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
      expect(metrics.titleWidth, `${scenario.name} title stub`).toBeGreaterThanOrEqual(48);
      expect(metrics.titleOverlap, `${scenario.name} title overlapped`).toBeLessThanOrEqual(1);
      heights.set(scenario.name, Math.round(metrics.height));
    }
    // 12 scenarios minus the install gate and the two chromeless minigames (Jammer, Lander).
    expect(heights.size).toBeGreaterThanOrEqual(9);
    expect(new Set(heights.values()).size, JSON.stringify([...heights])).toBe(1);
  });
}

test('the HUD Help pill is a 44px target reachable from every phase but chromeless play', async ({
  page,
}) => {
  for (const scenario of PHASE_SCENARIOS) {
    // Chromeless play has no HUD and no Help pill by design.
    if (scenario.chrome === 'none') continue;
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    const help = page.getByRole('button', { name: 'Help', exact: true });
    await expect(help).toBeVisible();
    await expect
      .poll(async () => (await help.boundingBox())?.width, { message: `${scenario.name} width` })
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await help.boundingBox())?.height, { message: `${scenario.name} height` })
      .toBeGreaterThanOrEqual(44);
    await help.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});
