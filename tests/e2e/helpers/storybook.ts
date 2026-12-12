import { expect, type Page } from '@playwright/test';
import { settleLayout } from './settle';

export const STORYBOOK_URL = `http://localhost:${process.env.STORYBOOK_PORT ?? '6006'}`;

const ELEMENTAL_PREFIXES = ['00-elemental-ui', '00-elemental-compositions'];

/** Every story id in the Storybook index (requires the Storybook dev server). */
export async function fetchAllStoryIds(): Promise<string[]> {
  const res = await fetch(`${STORYBOOK_URL}/index.json`);
  if (!res.ok) throw new Error(`index.json ${res.status}`);
  const data = (await res.json()) as { entries: Record<string, { id: string; type: string }> };
  return Object.values(data.entries)
    .filter((e) => e.type === 'story')
    .map((e) => e.id);
}

/** Story ids under the elemental design-system prefixes only. */
export async function fetchElementalStoryIds(): Promise<string[]> {
  const ids = await fetchAllStoryIds();
  return ids.filter((id) => ELEMENTAL_PREFIXES.some((p) => id.startsWith(p)));
}

/** The first story id starting with `prefix`; fails the test when none exists. */
export function requireStoryId(ids: string[], prefix: string): string {
  const id = ids.find((candidate) => candidate.startsWith(prefix));
  expect(id, `a story starting with ${prefix} exists`).toBeTruthy();
  return id as string;
}

/**
 * Opens a story in story mode and asserts the page loaded without console or
 * page errors. Listeners accumulate across calls on the same page (existing
 * convention: one page per test walks several stories).
 */
export async function openStory(page: Page, storyId: string): Promise<void> {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('validateDOMNesting')) {
        consoleErrors.push(text);
      }
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));

  await page.goto(`${STORYBOOK_URL}/iframe.html?id=${storyId}&viewMode=story`);
  await page.locator('#storybook-root').waitFor({ state: 'visible' });
  await settleLayout(page);

  expect(consoleErrors, `console errors in ${storyId}`).toEqual([]);
  expect(pageErrors, `page JS errors in ${storyId}`).toEqual([]);
}
