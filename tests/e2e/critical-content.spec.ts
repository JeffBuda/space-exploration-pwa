/**
 * BT-3: `data-ux-critical` content is audited like controls — a meaningful box,
 * on screen (or in its scroll region), unclipped, unobscured. This spec proves
 * the detector with deliberately broken fixtures injected into the real app,
 * and proves the shipped HUD marks (title, credits, energy) pass clean.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed } from './helpers/phaseScenarios';
import { auditLayout, expectCleanLayout } from './helpers/layoutAudit';

test.setTimeout(60_000);

test.beforeEach(async ({ page }) => {
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await page.goto('/space-exploration-pwa/');
});

test('shipped critical HUD content passes the audit (no false positives)', async ({ page }) => {
  await expectCleanLayout(page, 'hub screen with BT-3 marks');
  const violations = await auditLayout(page);
  expect(violations.filter((v) => v.element.includes('hud-credits'))).toEqual([]);
  expect(violations.filter((v) => v.element.includes('hud-energy'))).toEqual([]);
});

test('audit flags clipped, obscured, zero-sized and naked-truncated critical fixtures', async ({
  page,
}) => {
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.dataset.bt3Fixture = 'host';
    host.style.cssText =
      'position:fixed;left:0;right:0;bottom:0;height:180px;z-index:9999;background:#111;padding:8px';
    host.innerHTML = [
      '<div style="height:20px;overflow:hidden">',
      '<p data-ux-critical data-testid="bt3-clipped" style="margin:0;font-size:16px;line-height:20px">',
      'Clipped critical line one<br>second line cut off</p></div>',
      '<div style="position:relative;height:24px">',
      '<p data-ux-critical data-testid="bt3-obscured" style="margin:0">Obscured critical text</p>',
      '<div style="position:absolute;inset:0;background:#000"></div></div>',
      '<span data-ux-critical data-testid="bt3-zero" style="display:block;width:0;height:0;overflow:hidden">Zero</span>',
      '<span data-ux-critical data-ux-truncated data-testid="bt3-truncated"></span>',
      '<p data-ux-critical data-testid="bt3-clean" style="margin:0">Clean critical text</p>',
    ].join('');
    document.body.appendChild(host);
  });

  const violations = await auditLayout(page);
  const byTestId = (id: string) => violations.filter((v) => v.element.includes(id));

  expect(byTestId('bt3-clipped').map((v) => v.rule)).toContain('clipped');
  expect(byTestId('bt3-obscured').map((v) => v.rule)).toContain('obscured');
  expect(byTestId('bt3-zero')[0]?.detail).toContain('zero-sized');
  expect(byTestId('bt3-truncated')[0]?.detail).toContain('data-ux-truncated');
  expect(byTestId('bt3-clean')).toEqual([]);
});
