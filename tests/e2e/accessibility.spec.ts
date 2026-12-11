import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { settleLayout } from './helpers/settle';

const STORYBOOK_URL = `http://localhost:${process.env.STORYBOOK_PORT ?? '6006'}`;
const ELEMENTAL_PREFIXES = [
  '00-elemental-ui',
  '00-elemental-compositions',
  '03-minigames',
  '05-system-and-diagnostics-debugtab',
];

/** Shared axe rules that don't apply to stories embedded in Storybook's iframe. */
const STORYBOOK_IFRAME_RULES = ['landmark-one-main', 'page-has-heading-one', 'region'];

async function fetchStoryIds(): Promise<string[]> {
  const res = await fetch(`${STORYBOOK_URL}/index.json`);
  if (!res.ok) throw new Error(`index.json ${res.status}`);
  const data = (await res.json()) as { entries: Record<string, { id: string; type: string }> };
  return Object.values(data.entries)
    .filter((e) => e.type === 'story')
    .map((e) => e.id);
}

async function openStory(page: Page, storyId: string): Promise<void> {
  await page.goto(`${STORYBOOK_URL}/iframe.html?id=${storyId}&viewMode=story`);
  await page.locator('#storybook-root').waitFor({ state: 'visible' });
  await settleLayout(page);
}

/**
 * Storybook's a11y addon starts its own axe run after each story renders, so while that run
 * is in flight our `analyze()` throws "Axe is already running". That run is not this audit:
 * wait for it to finish and retry instead of flaking the gate on the race (it fails
 * deterministically on slower WebKit runs, where the addon's run reliably starts first).
 */
async function analyzeStory(page: Page) {
  const maxAttempts = 20;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await new AxeBuilder({ page }).disableRules(STORYBOOK_IFRAME_RULES).analyze();
    } catch (error) {
      const racingAddonRun =
        error instanceof Error && error.message.includes('Axe is already running');
      if (!racingAddonRun || attempt === maxAttempts - 1) throw error;
      await page.waitForTimeout(500);
    }
  }
  throw new Error('analyzeStory: exhausted retries');
}

test.describe('Accessibility audit', () => {
  test('StarMapCanvas (default) has no accessibility violations', async ({ page }) => {
    await page.goto(
      `${STORYBOOK_URL}/iframe.html?id=02-core-shell-and-map-starmapcanvas--01-sol-idle-default`
    );
    const results = await analyzeStory(page);
    expect(results.violations).toEqual([]);
  });

  test('every Elemental UI / Composition / Minigame story has no accessibility violations', async ({
    page,
  }) => {
    test.setTimeout(10 * 60_000);
    const ids = (await fetchStoryIds()).filter((id) =>
      ELEMENTAL_PREFIXES.some((p) => id.startsWith(p))
    );
    expect(ids.length).toBeGreaterThan(0);
    test.info().annotations.push({ type: 'elementalStoryCount', description: String(ids.length) });

    for (const storyId of ids) {
      await test.step(`a11y: ${storyId}`, async () => {
        await openStory(page, storyId);
        const results = await analyzeStory(page);
        // Report the rule ids in the failure message so regressions are actionable.
        const summary = results.violations
          .map((v) => `${v.id} (${v.nodes.length} node(s))`)
          .join(', ');
        expect(results.violations, `a11y violations in ${storyId}: ${summary}`).toEqual([]);
      });
    }
  });
});
