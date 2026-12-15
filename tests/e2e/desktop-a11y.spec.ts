/**
 * WI-03: the desktop deck at its smallest supported size (1280x720). Every game phase must
 * fit the viewport, expose focusable scroll regions and landmarks, have no tap target under
 * 28px, and raise no serious/critical axe finding (aria-valid-attr-value is the known Radix
 * tab-id artefact, suppressed everywhere in the app audits).
 */
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seedGameRun } from './helpers/seedIndexedDb';
import { settleLayout } from './helpers/settle';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const VIEWPORT = { width: 1280, height: 720 } as const;
const MIN_TARGET_PX = 28;

test.use({ viewport: VIEWPORT, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

async function undersizedTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const controls = document.querySelectorAll('button, [role="tab"], a[href]');
    return [...controls].flatMap((el) => {
      const { width, height } = el.getBoundingClientRect();
      if (width === 0 || (width >= min && height >= min)) return [];
      const name = el.getAttribute('aria-label') ?? el.textContent.slice(0, 30);
      return [`${name} ${Math.round(width)}x${Math.round(height)}`];
    });
  }, MIN_TARGET_PX);
}

for (const scenario of PHASE_SCENARIOS) {
  test(`${scenario.name} fits 1280x720 and is accessible`, async ({ page }) => {
    // Chromeless play has no desktop deck by design.
    test.skip(scenario.chrome === 'none', 'chromeless minigame play');
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    if (scenario.hideDrawer) {
      // End game has no desktop deck by design: no console tabs, dock visible instead.
      await expect(page.getByTestId('docked-console')).toHaveCount(0);
      await expect(page.getByTestId('bottom-drawer')).toHaveCount(0);
      await expect(page.getByTestId('screen-action-dock')).toBeVisible();
    } else {
      await expect(page.getByTestId('docked-console')).toBeVisible();
      await settleLayout(page);

      const consoleBox = await page.getByTestId('docked-console').boundingBox();
      expect(consoleBox).not.toBeNull();
      expect((consoleBox?.y ?? 0) + (consoleBox?.height ?? 0)).toBeLessThanOrEqual(VIEWPORT.height);
    }
    await settleLayout(page);

    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Active screen' })).toHaveAttribute(
      'tabindex',
      '0'
    );
    expect(await undersizedTargets(page)).toEqual([]);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .disableRules(['aria-valid-attr-value'])
      .analyze();
    const blocking = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    const summary = blocking.map((v) => `${v.id} x${v.nodes.length}`).join(', ');
    expect(blocking, `axe: ${summary}`).toEqual([]);
  });
}
