import type { Page } from '@playwright/test';

/** Whole number shown in a Top HUD chip (strips the locale commas and the CR/EN unit); -1 when absent. */
export async function hudNumber(page: Page, testId: 'hud-credits' | 'hud-energy'): Promise<number> {
  const text = await page.getByTestId(testId).textContent();
  const digits = text?.replace(/[^0-9]/g, '') ?? '';
  return digits ? Number(digits) : -1;
}
