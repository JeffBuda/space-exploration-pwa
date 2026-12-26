/**
 * The Next? pill sits in the HUD title row beside Help as a 44px+ target inside the viewport, in every phase except
 * the install gate (where it never appears) and chromeless play. It takes no row of its own, and
 * tapping it opens a modal that names the step.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const WIDTHS = [390, 360] as const;
const MIN_TARGET_PX = 43.5;

for (const width of WIDTHS) {
  for (const scenario of PHASE_SCENARIOS) {
    // Chromeless play has no HUD by design.
    if (scenario.chrome === 'none') continue;
    const installGate = scenario.name === 'INSTALL_GATE';
    const title = installGate
      ? `${scenario.name}: no Next? pill at ${width}px`
      : `${scenario.name}: Next? pill is a 44px+ HUD target that opens its modal at ${width}px`;
    test(title, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
      const pill = page.getByTestId('hud-next-button');
      if (installGate) {
        await expect(pill).toHaveCount(0);
        return;
      }
      await expect(pill).toBeVisible();
      await expect
        .poll(async () => (await pill.boundingBox())?.height ?? 0)
        .toBeGreaterThanOrEqual(MIN_TARGET_PX);
      const box = await pill.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width + 0.5);
      const helpBox = await page.getByTestId('hud-help-button').boundingBox();
      expect(helpBox, 'Help pill box').not.toBeNull();
      expect(
        Math.abs((box?.y ?? 0) - (helpBox?.y ?? 1000)),
        'same row as Help'
      ).toBeLessThanOrEqual(1);
      expect((box?.x ?? 0) + (box?.width ?? 0), 'immediately left of Help').toBeLessThanOrEqual(
        (helpBox?.x ?? 0) + 4
      );
      const overflow = await page
        .getByTestId('top-hud-bar')
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow, 'HUD overflow').toBeLessThanOrEqual(1);
      await pill.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  }
}
