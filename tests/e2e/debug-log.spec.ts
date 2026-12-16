/**
 * The Debug log (Comms > Log > Debug): the in-app trace of the viewport around the soft
 * keyboard, which a real iPhone fills and the player pastes back. Playwright has no soft
 * keyboard, so this proves the plumbing (events become lines, the probes are inert, the
 * controls work); what iOS reports is exactly what the trace exists to find out.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { openComms } from './helpers/drawer';
import { expectCleanLayout } from './helpers/layoutAudit';
import { hubSeed } from './helpers/phaseScenarios';

async function showDebugPill(page: Page) {
  await page.getByLabel('Filter by type').selectOption('debug');
  return page.getByTestId('debug-log');
}

async function openDebugLog(page: Page) {
  await openComms(page, 'Log');
  return showDebugPill(page);
}

test.describe('Debug log (390x844)', () => {
  test.beforeEach(async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  });

  test('is a visible filter option on the Log channel and starts with the session header', async ({
    page,
  }) => {
    const debug = await openDebugLog(page);
    await expect(debug).toBeVisible();
    await expect(debug.getByText('session', { exact: true })).toBeVisible();
    await expect(debug.getByTestId('debug-log-entry').first()).toBeVisible();
    await expectCleanLayout(page, 'Debug log');
  });

  test('a focus cycle in the StarBot input is traced, with measured heights', async ({ page }) => {
    await openComms(page, 'StarBot');
    const input = page.getByRole('textbox', { name: 'Message to StarBot' });
    // Voice-first composer: expand the text fallback when the engine has Web Speech.
    const typeInstead = page.getByRole('button', { name: 'Type instead' });
    await expect
      .poll(async () => (await typeInstead.isVisible()) || (await input.isVisible()))
      .toBe(true);
    if (await typeInstead.isVisible()) await typeInstead.click();
    await input.click();
    await input.blur();
    // Comms is already open on StarBot: switch channel, not tab.
    await page.getByRole('radio', { name: 'Log', exact: true }).click();
    const debug = await showDebugPill(page);
    // Labels carry the field type (and id/role when present): `focusin INPUT:text…`.
    await expect(debug.getByText(/^focusin INPUT/)).toBeVisible();
    await expect(debug.getByText(/^focusout INPUT/)).toBeVisible();
    const line = debug.getByTestId('debug-log-entry').filter({ hasText: 'vv ' }).first();
    await expect(line).toContainText('inner 390x844');
    await expect(line).toContainText('dvh=');
    await expect(line).toContainText('gap visual=');
  });

  test('Mark now adds a snapshot line and Clear empties the trace', async ({ page }) => {
    const debug = await openDebugLog(page);
    await debug.getByRole('button', { name: 'Mark now' }).click();
    await expect(debug.getByText('mark', { exact: true }).first()).toBeVisible();
    await debug.getByRole('button', { name: 'Clear' }).click();
    // Clear marks straight away, so the next trace begins with a fresh snapshot.
    await expect(debug.getByText('cleared', { exact: true })).toBeVisible();
    await expect(debug.getByText('session', { exact: true })).toHaveCount(0);
  });

  test('the diagnostic probes take no space and never block a tap', async ({ page }) => {
    const readProbes = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-viewport-probe]')].map((el) => {
          const style = getComputedStyle(el);
          return {
            width: el.getBoundingClientRect().width,
            visibility: style.visibility,
            pointerEvents: style.pointerEvents,
            position: style.position,
          };
        })
      );
    // Probes mount from an effect after first paint; poll so slow engines settle.
    await expect.poll(async () => (await readProbes()).length).toBe(5);
    const probes = await readProbes();
    expect(probes).toHaveLength(5);
    for (const probe of probes) {
      expect(probe).toEqual({
        width: 0,
        visibility: 'hidden',
        pointerEvents: 'none',
        position: 'fixed',
      });
    }
    const scroll = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      overflowY: document.documentElement.scrollHeight - window.innerHeight,
    }));
    expect(scroll.overflowX).toBeLessThanOrEqual(0);
    expect(scroll.overflowY).toBeLessThanOrEqual(0);
  });

  test('the lvh strip experiment sizes the shell to lvh, paints a band, and turns off again', async ({
    page,
  }) => {
    const debug = await openDebugLog(page);
    const experiments = page.getByTestId('viewport-experiments');
    const strip = experiments.getByRole('button', { name: 'lvh shell + red strip' });
    await expect(strip).toHaveAttribute('aria-pressed', 'false');
    await strip.click();
    await expect(strip).toHaveAttribute('aria-pressed', 'true');
    await expect(debug.getByText('exp lvh-strip: on', { exact: true })).toBeVisible();
    const band = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement, '::after');
      return { position: style.position, height: style.height, events: style.pointerEvents };
    });
    expect(band).toEqual({ position: 'absolute', height: '96px', events: 'none' });
    await strip.click();
    await expect(strip).toHaveAttribute('aria-pressed', 'false');
    const left = await page.evaluate(() =>
      document.documentElement.getAttribute('data-viewport-experiment')
    );
    expect(left).toBeNull();
  });

  test('nudge scroll returns the page to the top and leaves nothing applied', async ({ page }) => {
    const debug = await openDebugLog(page);
    await page
      .getByTestId('viewport-experiments')
      .getByRole('button', { name: 'Nudge scroll' })
      .click();
    await expect(debug.getByText('exp nudge: returned', { exact: true })).toBeVisible();
    const after = await page.evaluate(() => ({
      scrollY: window.scrollY,
      applied: document.documentElement.getAttribute('data-viewport-experiment'),
    }));
    expect(after).toEqual({ scrollY: 0, applied: null });
  });

  test('re-applying the viewport meta restores it exactly', async ({ page }) => {
    const debug = await openDebugLog(page);
    const before = await page.evaluate(
      () => document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? null
    );
    await page
      .getByTestId('viewport-experiments')
      .getByRole('button', { name: 'Re-apply viewport meta' })
      .click();
    await expect(debug.getByText('exp meta: restored', { exact: true })).toBeVisible();
    const after = await page.evaluate(
      () => document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? null
    );
    expect(after).toBe(before);
    expect(before).toContain('viewport-fit=cover');
  });
});
