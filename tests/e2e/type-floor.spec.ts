import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const FLOOR_PX = 12;
const MAX_SMALL_SHARE = 0.1;

interface TextSizes {
  small: number;
  total: number;
}

test.describe('Mobile type floor (390×844)', () => {
  test('at most 10% of visible text nodes are below 12px outside the HUD', async ({ page }) => {
    let small = 0;
    let total = 0;
    for (const { state } of PHASE_SCENARIOS) {
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      await expect(page.getByTestId('screen-stage')).toBeVisible();
      const sizes = await page.evaluate((floor): TextSizes => {
        const counts = { small: 0, total: 0 };
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const element = node.parentElement;
          if (!node.textContent?.trim() || !element?.checkVisibility()) continue;
          if (element.closest('[data-testid="top-hud-bar"]')) continue;
          counts.total += 1;
          if (parseFloat(getComputedStyle(element).fontSize) < floor) counts.small += 1;
        }
        return counts;
      }, FLOOR_PX);
      small += sizes.small;
      total += sizes.total;
    }
    expect(total).toBeGreaterThan(200);
    test.info().annotations.push({ type: 'small-text-share', description: `${small}/${total}` });
    expect(small / total).toBeLessThanOrEqual(MAX_SMALL_SHARE);
  });
});
