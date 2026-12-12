/**
 * Spacing, padding, and sibling-relationship contracts (BT-8): the gaps and
 * insets between related elements, which visibility/clipping audits cannot see.
 * Each group below is an explicit `data-ux-layout-group` in production code and
 * is measured by `expectLayoutGroup` (`helpers/layoutGroups.ts`): direct
 * children must not overlap, consecutive-sibling gaps must match the group's
 * computed gap/margin tokens, and boundary children must keep their padding
 * inset. Token values are the Tailwind spacing scale (1=4px, 1.5=6px, 2=8px,
 * 3=12px, 4=16px, 6=24px); computed-style assertions pin the token itself so
 * shrinking the class fails even when the rendered gap shrinks with it.
 *
 * Intentional compact/overlapping designs, narrowly exempted:
 *  - `gap-1` (4px) groups — tab bar, HUD rows/chips, action dock — are dense by
 *    design; their floor is the token itself, not a larger minimum.
 *  - TradeRow's internal `gap-0.5` text lines and ProgressMeter's `mt-0.5`
 *    zone strip sit *inside* subcomponents, below the measured group boundary.
 *  - Absolute overlays (progress fill/zone, reveal tile glow) are not in-flow
 *    siblings and are excluded from group measurement.
 * Distributing (`justify-between`) groups promise at least the token gap, since
 * free space is spread between the children.
 */
import { test, expect, type Page } from '@playwright/test';
import {
  expectComputedGap,
  expectComputedPadding,
  expectLayoutGroup,
} from './helpers/layoutGroups';
import {
  fetchAllStoryIds,
  fetchElementalStoryIds,
  openStory,
  requireStoryId,
} from './helpers/storybook';

async function openStoryByPrefix(page: Page, prefix: string): Promise<void> {
  const ids = await fetchElementalStoryIds();
  await openStory(page, requireStoryId(ids, prefix));
}

const group = (page: Page, name: string) => page.locator(`[data-ux-layout-group="${name}"]`);

test.describe('BT-8 spacing contracts: trade rows', () => {
  test('rows keep px-3/py-2 padding insets and the gap-3 cluster separation', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-traderow--01-row-states');
    const rows = group(page, 'trade-row');
    expect(await rows.count(), 'three market rows').toBe(3);
    for (let i = 0; i < 3; i++) {
      const row = rows.nth(i);
      await expectComputedPadding(row, `trade row ${i}`, {
        left: 12,
        right: 12,
        top: 8,
        bottom: 8,
      });
      await expectComputedGap(row, `trade row ${i}`, { column: 12 });
      await expectLayoutGroup(row, `trade row ${i}`, {
        minGap: 12,
        paddingSides: ['left', 'right'],
      });
    }
  });

  test('stress row: seven-digit quotes keep the same padding and gap contract', async ({
    page,
  }) => {
    await openStoryByPrefix(page, '00-elemental-ui-traderow--03-stress-row');
    const row = page.getByTestId('trade-row-Es');
    await expectComputedPadding(row, 'stress trade row', {
      left: 12,
      right: 12,
      top: 8,
      bottom: 8,
    });
    await expectLayoutGroup(row, 'stress trade row', {
      minGap: 12,
      paddingSides: ['left', 'right'],
    });
  });
});

test.describe('BT-8 spacing contracts: progress meters and reveal cards', () => {
  test('meters keep the space-y-1.5 label-to-track gap at every value', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-progressmeter--01-progress-states');
    const meters = group(page, 'progress-meter');
    expect(await meters.count(), 'five meters').toBe(5);
    for (let i = 0; i < 5; i++) {
      await expectLayoutGroup(meters.nth(i), `progress meter ${i}`, { minGap: 6 });
    }
  });

  test('long label wraps in the header without collapsing the track gap', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-progressmeter--07-long-label');
    await expectLayoutGroup(group(page, 'progress-meter').first(), 'long-label meter', {
      minGap: 6,
    });
  });

  test('target-zone strip keeps its mt-0.5 separation below the track', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-progressmeter--06-target-zone');
    const meters = group(page, 'progress-meter');
    expect(await meters.count(), 'three zoned meters').toBe(3);
    for (let i = 0; i < 3; i++) {
      // Header→track is 6px (space-y-1.5); track→zone strip is the intentional
      // compact 2px (mt-0.5). Per-pair equality to the computed tokens is what
      // binds here, so the floor is the smaller token.
      await expectLayoutGroup(meters.nth(i), `zoned meter ${i}`, { minGap: 2 });
    }
  });

  test('RevealCard sections keep gap-3; neighbour badges keep gap-1.5', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-revealcard--01-common-element');
    const card = group(page, 'reveal-card').first();
    await expectComputedGap(card, 'RevealCard', { row: 12 });
    await expectLayoutGroup(card, 'RevealCard', { minGap: 12 });
    const neighbours = group(page, 'reveal-neighbours').first();
    await expectComputedGap(neighbours, 'RevealCard neighbours', { column: 6 });
    await expectLayoutGroup(neighbours, 'RevealCard neighbours', { minGap: 6 });
  });
});

test.describe('BT-8 spacing contracts: modal sections', () => {
  test('dialog keeps p-6 boundary insets and the gap-4 section separation', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-modalsheet--03-alert');
    const dialog = group(page, 'modal-sheet');
    await expectComputedPadding(dialog, 'standard dialog', {
      top: 24,
      right: 24,
      bottom: 24,
      left: 24,
    });
    await expectComputedGap(dialog, 'standard dialog', { row: 16, column: 16 });
    await expectLayoutGroup(dialog, 'standard dialog', {
      minGap: 16,
      paddingSides: ['left', 'right', 'top', 'bottom'],
    });
  });

  test('sheet variant keeps the same padding/gap tokens', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-modalsheet--06-sheet');
    const dialog = group(page, 'modal-sheet');
    await expectComputedPadding(dialog, 'sheet dialog', {
      top: 24,
      right: 24,
      bottom: 24,
      left: 24,
    });
    await expectLayoutGroup(dialog, 'sheet dialog', { minGap: 16 });
  });

  test('long content: section gaps survive internal scrolling (padding sides exempt)', async ({
    page,
  }) => {
    await openStoryByPrefix(page, '00-elemental-ui-modalsheet--07-long-content');
    const dialog = group(page, 'modal-sheet');
    await expectComputedPadding(dialog, 'long-content dialog', {
      top: 24,
      right: 24,
      bottom: 24,
      left: 24,
    });
    // The footer sits below the scrollport fold, so its bottom inset is the
    // scroll offset, not the padding token; sibling gaps are scroll-invariant.
    await expectLayoutGroup(dialog, 'long-content dialog', { minGap: 16 });
  });
});

test.describe('BT-8 spacing contracts: navigation and button groups', () => {
  test('tab bar keeps p-1/gap-1 — the intentional compact navigation spacing', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-tabs--04-equal-width-tabs');
    const tabs = group(page, 'tabs').first();
    await expectComputedPadding(tabs, 'tab bar', { top: 4, right: 4, bottom: 4, left: 4 });
    await expectComputedGap(tabs, 'tab bar', { column: 4 });
    await expectLayoutGroup(tabs, 'tab bar', {
      minGap: 4,
      paddingSides: ['left', 'right', 'top', 'bottom'],
    });

    await openStoryByPrefix(page, '00-elemental-ui-tabs--05-long-labels');
    await expectLayoutGroup(group(page, 'tabs').first(), 'long-label tab bar', { minGap: 4 });
  });

  test('stepper label row and -/input/+ controls keep gap-1.5/gap-2', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-inputcontrols--01-stepper-variants');
    const steppers = group(page, 'stepper');
    expect(await steppers.count(), 'two labelled steppers').toBe(2);
    for (let i = 0; i < (await steppers.count()); i++) {
      await expectLayoutGroup(steppers.nth(i), `stepper ${i}`, { minGap: 6 });
    }
    await expectComputedGap(steppers.first(), 'labelled stepper', { row: 6 });
    const controls = group(page, 'stepper-controls');
    expect(await controls.count(), 'one control row per stepper').toBe(2);
    for (let i = 0; i < (await controls.count()); i++) {
      await expectComputedGap(controls.nth(i), `stepper controls ${i}`, { column: 8 });
      await expectLayoutGroup(controls.nth(i), `stepper controls ${i}`, { minGap: 8 });
    }
  });

  test('action dock keeps its intentional compact gap-1 between CTAs', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-actiondockgrid--01-two-per-row');
    const dock = group(page, 'action-dock').first();
    await expectComputedGap(dock, 'action dock', { row: 4, column: 4 });
    await expectLayoutGroup(dock, 'action dock', { minGap: 4 });
  });
});

test.describe('BT-8 spacing contracts: HUD composition', () => {
  test('dense HUD keeps the gap-1 row and wallet-chip separations', async ({ page }) => {
    const ids = await fetchAllStoryIds();
    await openStory(page, requireStoryId(ids, '02-core-shell-and-map-tophudbar--dense'));
    // Fixed h-7 rows and h-6 chips are dense by design: gap-1 is the token.
    await expectComputedGap(group(page, 'hud-rows').first(), 'HUD rows', { row: 4 });
    await expectLayoutGroup(group(page, 'hud-rows').first(), 'HUD rows', { minGap: 4 });
    await expectLayoutGroup(group(page, 'hud-wallet-chips').first(), 'HUD wallet chips', {
      minGap: 4,
    });
  });
});

test('BT-8 negative controls: collapsed gap, overlapping siblings, lost padding are rejected', async ({
  page,
}) => {
  // Too-small gap: zeroing the computed gap token must trip the token floor.
  await openStoryByPrefix(page, '00-elemental-ui-inputcontrols--01-stepper-variants');
  const controls = group(page, 'stepper-controls').first();
  await controls.evaluate((el) => {
    el.style.columnGap = '0px';
  });
  await expect(
    expectLayoutGroup(controls, 'mutated stepper controls', { minGap: 8 })
  ).rejects.toThrow(/spacing-token floor/);

  // Overlap: offsetting the quotes column over the title cluster (a relative
  // shift, as a stray positioned utility would do) must trip the no-overlap
  // sibling rule.
  await openStoryByPrefix(page, '00-elemental-ui-traderow--01-row-states');
  const row = group(page, 'trade-row').first();
  await row.evaluate((el) => {
    const quotes = el.lastElementChild;
    if (quotes instanceof HTMLElement) {
      quotes.style.position = 'relative';
      quotes.style.left = '-200px';
    }
  });
  await expect(expectLayoutGroup(row, 'mutated trade row', { minGap: 12 })).rejects.toThrow(
    /must not overlap/
  );

  // Lost boundary padding: stripping padding-left must trip the token check.
  await openStoryByPrefix(page, '00-elemental-ui-modalsheet--03-alert');
  const dialog = group(page, 'modal-sheet');
  await dialog.evaluate((el) => {
    el.style.setProperty('padding-left', '0px', 'important');
  });
  // WebKit reports the dialog entry animation's values until it settles, so
  // poll for the mutated computed value rather than reading it once.
  await expect
    .poll(async () => dialog.evaluate((el) => getComputedStyle(el).paddingLeft), {
      message: 'mutated padding-left applies after the entry animation',
    })
    .toBe('0px');
  await expect(expectComputedPadding(dialog, 'mutated dialog', { left: 24 })).rejects.toThrow(
    /padding-left/
  );
});
