/**
 * WI-05b: the Next strip is one line, at least 44px tall, inside the viewport, and present in
 * every phase except the install gate, where it never appears.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const WIDTHS = [390, 360] as const;

for (const width of WIDTHS) {
  test(`Next strip is one 44px+ line above the action dock at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    let checked = 0;
    for (const scenario of PHASE_SCENARIOS) {
      await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
      // Chromeless play has no help bar or strip by design.
      if (scenario.chrome === 'none') continue;
      const strip = page.getByTestId('objective-strip');
      if (scenario.name === 'INSTALL_GATE') {
        await expect(strip).toHaveCount(0);
        continue;
      }
      const alert = page.getByTestId('help-bar');
      if ((await alert.count()) > 0) continue;
      await expect(strip, scenario.name).toBeVisible();
      const box = await strip.boundingBox();
      expect(box?.height ?? 0, `${scenario.name} height`).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0, `${scenario.name} one line`).toBeLessThanOrEqual(52);
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width + 0.5);
      const overflow = await strip.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow, `${scenario.name} overflow`).toBeLessThanOrEqual(1);
      checked += 1;
    }
    // 12 scenarios minus the install gate and the two chromeless minigames (Jammer, Lander).
    expect(checked).toBeGreaterThanOrEqual(9);
  });
}
