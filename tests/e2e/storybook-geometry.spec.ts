/**
 * Storybook component geometry tier (BT-6): the app layout audit
 * (`helpers/layoutAudit.ts`) run against isolated stories at the phone viewport,
 * without booting or seeding the full PWA. Coverage is deliberate, not
 * exhaustive: `GEOMETRY_MANIFEST` lists the important elemental/composition
 * stories whose layout the app depends on; the manifest test reports every
 * elemental story NOT in it (as a test attachment) so drift is visible instead
 * of silent. Per-component contracts (spacing, stress content) arrive in BT-7+.
 */
import { test, expect, type Page } from '@playwright/test';
import { auditLayout, expectCleanLayout } from './helpers/layoutAudit';
import {
  fetchAllStoryIds,
  fetchElementalStoryIds,
  openStory,
  requireStoryId,
} from './helpers/storybook';

interface GeometryStory {
  /** Story-id prefix resolved against the Storybook index. */
  readonly storyIdPrefix: string;
  /** Also assert visible primary buttons keep a 44px touch target. */
  readonly touchTarget?: boolean;
}

const GEOMETRY_MANIFEST: readonly GeometryStory[] = [
  { storyIdPrefix: '00-elemental-ui-actionbutton--01-default-primary', touchTarget: true },
  { storyIdPrefix: '00-elemental-ui-statusbadge--01-badge-variants' },
  { storyIdPrefix: '00-elemental-ui-progressmeter--01-progress-states' },
  { storyIdPrefix: '00-elemental-ui-inputcontrols--01-stepper-variants' },
  { storyIdPrefix: '00-elemental-ui-cadenceclickerbutton--01-base-tap', touchTarget: true },
  { storyIdPrefix: '00-elemental-ui-tabs--', touchTarget: true },
  { storyIdPrefix: '00-elemental-ui-modalsheet--01-standard-modal' },
  { storyIdPrefix: '00-elemental-ui-modalsheet--02-explicit-dismiss' },
  { storyIdPrefix: '00-elemental-ui-modalsheet--03-alert' },
  { storyIdPrefix: '00-elemental-ui-modalsheet--06-sheet' },
  { storyIdPrefix: '00-elemental-ui-modalsheet--07-long-content' },
  { storyIdPrefix: '00-elemental-ui-statusbadge--04-long-label' },
  { storyIdPrefix: '00-elemental-ui-progressmeter--07-long-label' },
  { storyIdPrefix: '00-elemental-ui-traderow--03-stress-row' },
  { storyIdPrefix: '00-elemental-ui-tabs--05-long-labels' },
  { storyIdPrefix: '00-elemental-ui-revealcard--01-common-element' },
  { storyIdPrefix: '00-elemental-ui-traderow--' },
  { storyIdPrefix: '00-elemental-ui-objectivestrip--' },
  { storyIdPrefix: '00-elemental-ui-actiondockgrid--' },
  { storyIdPrefix: '00-elemental-ui-helpbar--' },
  { storyIdPrefix: '00-elemental-ui-elementalslider--' },
  { storyIdPrefix: '00-elemental-compositions-filterablelistwithstepper--01-interactive' },
  { storyIdPrefix: '00-elemental-compositions-timedtaskcardwithcadenceboost--01-timed-task-card' },
  {
    storyIdPrefix:
      '00-elemental-compositions-headertoolbarwithmenuandmodal--01-header-toolbar-with-menu-and-modal',
  },
];

async function expectPrimaryTouchTargets(page: Page, where: string): Promise<void> {
  const buttons = page.locator('button');
  const count = Math.min(await buttons.count(), 6);
  let checked = 0;
  for (let i = 0; i < count; i++) {
    const el = buttons.nth(i);
    if (!(await el.isVisible().catch(() => false))) continue;
    const box = await el.boundingBox();
    if (!box) throw new Error(`${where}: button ${i} has no bounding box`);
    expect(box.height, `${where}: button ${i} touch-target height`).toBeGreaterThanOrEqual(44);
    checked += 1;
  }
  expect(checked, `${where}: at least one visible button`).toBeGreaterThan(0);
}

test.describe('Storybook geometry manifest', () => {
  test('every manifest story exists and untested elemental stories are reported', async () => {
    const ids = await fetchAllStoryIds();
    expect(ids.length).toBeGreaterThan(0);
    for (const entry of GEOMETRY_MANIFEST) {
      expect(
        ids.some((id) => id.startsWith(entry.storyIdPrefix)),
        entry.storyIdPrefix
      ).toBe(true);
    }
    const elemental = ids.filter(
      (id) => id.startsWith('00-elemental-ui') || id.startsWith('00-elemental-compositions')
    );
    const covered = elemental.filter((id) =>
      GEOMETRY_MANIFEST.some((entry) => id.startsWith(entry.storyIdPrefix))
    );
    const untested = elemental.filter((id) => !covered.includes(id));
    test.info().annotations.push({
      type: 'geometryManifest',
      description: `${covered.length}/${elemental.length} elemental stories geometry-audited`,
    });
    await test.info().attach('untested-elemental-stories', {
      body: untested.join('\n') || '(none)',
      contentType: 'text/plain',
    });
  });
});

for (const entry of GEOMETRY_MANIFEST) {
  test(`geometry clean: ${entry.storyIdPrefix}`, async ({ page }) => {
    const ids = await fetchElementalStoryIds();
    const storyId = requireStoryId(ids, entry.storyIdPrefix);
    await openStory(page, storyId);
    // The Storybook canvas is a permitted scroll region (unlike the app shell):
    // demos taller than the viewport scroll instead of failing outside-viewport.
    await expectCleanLayout(page, `story ${storyId}`, { documentScrolls: true });
    if (entry.touchTarget) await expectPrimaryTouchTargets(page, `story ${storyId}`);
  });
}

test('geometry audit reports a button covered after mount (negative control)', async ({ page }) => {
  const ids = await fetchElementalStoryIds();
  const storyId = requireStoryId(ids, GEOMETRY_MANIFEST[0].storyIdPrefix);
  await openStory(page, storyId);
  await expectCleanLayout(page, `story ${storyId} before overlay`, { documentScrolls: true });
  await page.evaluate(() => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:red';
    document.body.appendChild(overlay);
  });
  const violations = await auditLayout(page);
  expect(
    violations.some((v) => v.rule === 'obscured'),
    JSON.stringify(violations)
  ).toBe(true);
});
