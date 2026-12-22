/**
 * Desktop button width contract (>=1024px). Action buttons are content-sized with a sane
 * maximum, never full-width slabs stretched across a 500px+ pane. Geometry only.
 *
 * Walks every game phase and every rail tab at the desktop deck width (1440) and at the
 * tablet/desktop column width (1100), and fails on any plain button wider than the cap.
 * Roled controls (tabs, switches, radios) and `[data-row]` list rows are exempt.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

/** Mirrors the ActionButton desktop cap (`lg:max-w-72` = 288px) plus slack for borders. */
const MAX_BUTTON_WIDTH = 300;
const RAIL_TABS = ['Cargo', 'Financials', 'Game', 'Goals', 'Debug'] as const;

interface Offender {
  label: string;
  width: number;
}

async function wideButtons(page: Page): Promise<Offender[]> {
  return page.evaluate((max) => {
    const out: { label: string; width: number }[] = [];
    for (const el of document.querySelectorAll('button')) {
      if (el.getAttribute('role') || el.closest('[data-row]') || el.closest('[data-row-exempt]')) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width > max) {
        const label = el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 40);
        out.push({ label, width: Math.round(rect.width) });
      }
    }
    return out;
  }, MAX_BUTTON_WIDTH);
}

test.describe(`buttons stay below ${MAX_BUTTON_WIDTH}px at 1440px and 1100px wide`, () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
  });

  for (const { name, state, hideDrawer } of PHASE_SCENARIOS) {
    test(name, async ({ page }) => {
      await seedGameRun(page, { state, lastTimestampMs: Date.now() });
      await expect(
        page.getByTestId('screen-stage').or(page.getByTestId('desktop-deck'))
      ).toBeVisible();
      expect(await wideButtons(page), `${name} default (1440px)`).toEqual([]);
      if (!hideDrawer) {
        for (const tab of RAIL_TABS) {
          const trigger = page.getByRole('tab', { name: tab, exact: true });
          if ((await trigger.count()) === 0) continue;
          await trigger.click();
          expect(await wideButtons(page), `${name} / ${tab} (1440px)`).toEqual([]);
        }
      }
      // Resize in-place to verify the narrow desktop column without a second full page boot.
      await page.setViewportSize({ width: 1100, height: 900 });
      await expect(
        page.getByTestId('screen-stage').or(page.getByTestId('desktop-deck'))
      ).toBeVisible();
      expect(await wideButtons(page), `${name} default (1100px)`).toEqual([]);
    });
  }
});
