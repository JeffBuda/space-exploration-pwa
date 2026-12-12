import type { Page } from '@playwright/test';

/**
 * Let pending layout/styles settle for two animation frames. Replaces fixed
 * `waitForTimeout` sleeps: resolves as soon as the browser has painted twice
 * instead of after an arbitrary delay.
 */
export async function settleLayout(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );
}
