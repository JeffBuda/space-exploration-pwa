import type { Page } from '@playwright/test';

/** Leading whole number of a Top HUD chip (locale commas stripped); -1 when absent. */
export async function hudNumber(page: Page, testId: 'hud-credits' | 'hud-energy'): Promise<number> {
  const text = await page.getByTestId(testId).textContent();
  const leading = /\d[\d,]*/.exec(text ?? '')?.[0].replace(/,/g, '');
  return leading ? Number(leading) : -1;
}
