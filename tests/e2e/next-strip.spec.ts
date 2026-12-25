/**
 * The Next? pill sits in the HUD as a 44px+ target inside the viewport, in every phase except
 * the install gate (where it never appears) and chromeless play. It takes no row of its own, and
 * tapping it opens a modal that names the step.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const WIDTHS = [390, 360] as const;

for (const width of WIDTHS) {
  test(`Next? pill is a 44px+ HUD target that opens its modal at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    let checked = 0;
    for (const scenario of PHASE_SCENARIOS) {
      await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
      // Chromeless play has no HUD by design.
      if (scenario.chrome === 'none') continue;
      const pill = page.getByTestId('hud-next-button');
      if (scenario.name === 'INSTALL_GATE') {
        await expect(pill).toHaveCount(0);
        continue;
      }
      await expect(pill, scenario.name).toBeVisible();
      const box = await pill.boundingBox();
      expect(box?.height ?? 0, `${scenario.name} height`).toBeGreaterThanOrEqual(43.5);
      expect(box?.width ?? 0, `${scenario.name} width`).toBeGreaterThanOrEqual(43.5);
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width + 0.5);
      const hud = page.getByTestId('top-hud-bar');
      const overflow = await hud.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow, `${scenario.name} HUD overflow`).toBeLessThanOrEqual(1);
      await pill.click();
      await expect(page.getByRole('dialog'), `${scenario.name} modal`).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      checked += 1;
    }
    // 12 scenarios minus the install gate and the two chromeless minigames (Jammer, Lander).
    expect(checked).toBeGreaterThanOrEqual(9);
  });
}
