/**
 * Per-component layout contracts (BT-7): one small, meaningful contract set per
 * core design-system family, asserted in a real browser against isolated stories
 * (the BT-6 geometry tier in `storybook-geometry.spec.ts` runs the generic audit;
 * this file pins what each component promises in its own documentation).
 *
 * Contracts assert design tokens and documented variants, not per-story pixels:
 * the 44px touch floor (`ActionButton`, tabs, stepper), badge heights from
 * `h-7`/`h-8`, the `h-2` progress track, `min-h-14` trade rows, and each
 * `ModalSheet` variant's viewport geometry. Content-stress stories (long badge
 * label, seven-digit prices, long tab names, long modal copy) prove the
 * intentional-truncation and internal-scroll models instead of hiding them.
 * A negative control at the end mutates a live DOM node and proves the
 * contracts reject it, so a green run means the assertions can fail.
 */
import { test, expect, type Page } from '@playwright/test';
import { expectVisibleWithoutScrolling } from './helpers/layoutAudit';
import {
  TOUCH_TARGET_MIN,
  boxOf,
  boxesOverlap,
  clippedTextDetail,
  expectContained,
  expectLabelCentred,
  expectNoOverlap,
  expectTextFits,
  expectTextInset,
  expectTouchTargets,
  expectWithinViewport,
  labelledBoxes,
  progressFills,
  progressZones,
} from './helpers/componentContracts';
import { fetchElementalStoryIds, openStory, requireStoryId } from './helpers/storybook';

async function openContractStory(page: Page, prefix: string): Promise<void> {
  const ids = await fetchElementalStoryIds();
  await openStory(page, requireStoryId(ids, prefix));
}

const BUTTON = '00-elemental-ui-actionbutton--';
const BADGE = '00-elemental-ui-statusbadge--';
const PROGRESS = '00-elemental-ui-progressmeter--';
const TABS = '00-elemental-ui-tabs--';
const MODAL = '00-elemental-ui-modalsheet--';

test.describe('BT-7 component contracts: buttons', () => {
  test('ActionButton default: 44px floor, centred label, text fits', async ({ page }) => {
    await openContractStory(page, `${BUTTON}01-default-primary`);
    const button = page.getByRole('button', { name: 'Primary Action' });
    const box = await boxOf(button, 'ActionButton default');
    expect(box.height, 'ActionButton default height (min-h-[44px] token)').toBeGreaterThanOrEqual(
      TOUCH_TARGET_MIN
    );
    await expectLabelCentred(button, 'ActionButton default');
    await expectTextFits(button, 'ActionButton default');
  });

  test('ActionButton states: every variant keeps the floor, disabled stays disabled', async ({
    page,
  }) => {
    await openContractStory(page, `${BUTTON}02-`);
    await expectTouchTargets(page, 'button', 'ActionButton states');
    await expect(page.getByRole('button', { name: 'Disabled Action' })).toBeDisabled();
  });

  test('ActionButton icon-only: square 44px targets', async ({ page }) => {
    await openContractStory(page, `${BUTTON}03-icon-only`);
    await expectTouchTargets(page, 'button', 'ActionButton icon-only', { square: true });
  });

  test('CadenceClickerButton: base tap floor + feedback below, tall thumb target, disabled', async ({
    page,
  }) => {
    await openContractStory(page, '00-elemental-ui-cadenceclickerbutton--01-base-tap');
    const tap = page.getByRole('button', { name: /Time-Skip/i });
    const box = await boxOf(tap, 'CadenceClickerButton base');
    expect(box.height, 'Cadence base height').toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
    expect(box.width, 'Cadence base width (min-w-[140px] token)').toBeGreaterThanOrEqual(140);
    await expectNoOverlap(tap, page.getByText(/Combo: 0x/), 'Cadence button vs feedback line');

    await openContractStory(page, '00-elemental-ui-cadenceclickerbutton--05-tall');
    const tallBox = await boxOf(
      page.getByRole('button', { name: /Tap to accelerate/i }),
      'Cadence tall'
    );
    expect(tallBox.height, 'Cadence tall height (min-h-[72px] token)').toBeGreaterThanOrEqual(72);

    await openContractStory(page, '00-elemental-ui-cadenceclickerbutton--04-disabled-state');
    const disabled = page.getByRole('button', { name: 'Disabled' });
    await expect(disabled).toBeDisabled();
    const disabledBox = await boxOf(disabled, 'Cadence disabled');
    expect(disabledBox.height, 'Cadence disabled height').toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
  });
});

test.describe('BT-7 component contracts: tabs', () => {
  test('selected tab is visible, labels fit, real click flips selection and content', async ({
    page,
  }) => {
    await openContractStory(page, `${TABS}01-two-tabs`);
    await expectTouchTargets(page, '[role="tab"]', 'Tabs two-tab triggers');
    const tabList = page.getByRole('tablist');
    const selected = page.getByRole('tab', { name: 'Tab A' });
    await expect(selected).toHaveAttribute('aria-selected', 'true');
    await expectContained(selected, tabList, 'selected tab inside tab bar');
    await expectTextFits(selected, 'selected tab label');

    await page.getByRole('tab', { name: 'Tab B' }).click();
    await expect(page.getByRole('tab', { name: 'Tab B' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Content for Tab B')).toBeVisible();
  });

  test('disabled tab is non-interactive; equal-width tabs share the bar evenly', async ({
    page,
  }) => {
    await openContractStory(page, `${TABS}03-disabled-tab`);
    await expect(page.getByRole('tab', { name: 'Tab C' })).toBeDisabled();

    await openContractStory(page, `${TABS}04-equal-width-tabs`);
    const triggers = page.getByRole('tab');
    const widths: number[] = [];
    for (let i = 0; i < (await triggers.count()); i++) {
      widths.push((await boxOf(triggers.nth(i), 'equal-width tab')).width);
    }
    expect(widths.length, 'equal-width tab count').toBeGreaterThan(1);
    for (const width of widths) {
      expect(
        Math.abs(width - widths[0]),
        'equal-width tabs differ by at most rounding'
      ).toBeLessThanOrEqual(2);
    }
  });

  test('long tab labels scroll inside the tab bar, never the document', async ({ page }) => {
    await openContractStory(page, `${TABS}05-long-labels`);
    await expectTouchTargets(page, '[role="tab"]', 'long-label tab triggers');
    const scroll = await page.getByRole('tablist').evaluate((el) => ({
      overflowX: getComputedStyle(el).overflowX,
      scrollable: el.scrollWidth > el.clientWidth + 1,
    }));
    expect(scroll.overflowX, 'tab bar is the intentional horizontal scroll region').toMatch(
      /(auto|scroll)/
    );
    expect(scroll.scrollable, 'long labels overflow the bar itself (scrollable), proved').toBe(
      true
    );
    const doc = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
    }));
    expect(doc.scrollWidth, 'document has no horizontal overflow').toBeLessThanOrEqual(
      doc.innerWidth + 1
    );
  });
});

test.describe('BT-7 component contracts: badges', () => {
  test('regular badges hold the h-8 token height with padding-token text insets', async ({
    page,
  }) => {
    await openContractStory(page, `${BADGE}01-badge-variants`);
    const badges = await labelledBoxes(page, 'span.h-8');
    expect(badges.length, 'five tone badges').toBe(5);
    for (const { label, box } of badges) {
      expect(Math.abs(box.height - 32), `"${label}" height = h-8 token`).toBeLessThanOrEqual(1);
    }
    const first = page.locator('span.h-8').first();
    await expectTextInset(first, 'StatusBadge variants');
    await expectTextFits(first.locator('span').first(), 'StatusBadge variants text');
  });

  test('compact badges hold h-7; leading icon stays inside the badge', async ({ page }) => {
    await openContractStory(page, `${BADGE}03-tiers-and-icon`);
    const compact = page.locator('span.h-7').filter({ hasText: 'Status Label' });
    const compactBox = await boxOf(compact, 'compact badge');
    expect(
      Math.abs(compactBox.height - 28),
      'compact badge height = h-7 token'
    ).toBeLessThanOrEqual(1);
    const withIcon = page.locator('span.h-8').filter({ hasText: 'Level 1' });
    await expectContained(withIcon.locator('svg'), withIcon, 'badge icon inside badge');
  });

  test('long label truncates inside its slot with the full label in title (stress)', async ({
    page,
  }) => {
    await openContractStory(page, `${BADGE}04-long-label`);
    const badge = page.locator('span.h-8').filter({ hasText: 'Route compromised' });
    const badgeBox = await boxOf(badge, 'long-label badge');
    expect(badgeBox.width, 'badge stays inside the w-36 slot').toBeLessThanOrEqual(144 + 1);
    const text = badge.locator('span').first();
    const metrics = await text.evaluate((el) => ({
      truncated: el.scrollWidth > el.clientWidth + 1,
      title: el.getAttribute('title'),
    }));
    expect(metrics.truncated, 'long label actually truncates (stress is real)').toBe(true);
    expect(metrics.title, 'full label carried by title').toBe('Route compromised — pirates ahead');
    await expectTextFits(text, 'long-label badge text');
  });
});

test.describe('BT-7 component contracts: progress meters', () => {
  test('fills track the value at 0/25/50/85/100; labels left, values right, no overlap', async ({
    page,
  }) => {
    await openContractStory(page, `${PROGRESS}01-progress-states`);
    const fills = await progressFills(page);
    expect(fills.map((f) => f.value)).toEqual([0, 25, 50, 85, 100]);
    for (const fill of fills) {
      expect(Math.abs(fill.trackHeight - 8), 'track height = h-2 token').toBeLessThanOrEqual(1);
      expect(
        Math.abs(fill.fraction - (fill.value ?? 0) / 100),
        `fill fraction at ${fill.value}%`
      ).toBeLessThanOrEqual(0.02);
    }
    const bars = page.locator('[role="progressbar"]');
    const labels = page.getByText('Progress', { exact: true });
    const values = page.locator('span').filter({ hasText: /^\d+%$/ });
    for (let i = 0; i < fills.length; i++) {
      const barBox = await boxOf(bars.nth(i), `progress bar ${i}`);
      const labelBox = await boxOf(labels.nth(i), `progress label ${i}`);
      const valueBox = await boxOf(values.nth(i), `progress value ${i}`);
      expect(
        Math.abs(labelBox.x - barBox.x),
        `label ${i} left-aligned to track`
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(valueBox.x + valueBox.width - (barBox.x + barBox.width)),
        `value ${i} right-aligned to track`
      ).toBeLessThanOrEqual(2);
      expect(boxesOverlap(labelBox, valueBox), `label/value ${i} must not overlap`).toBe(false);
    }
  });

  test('indeterminate sweeps; target zone spans its 60-85% band inside the track', async ({
    page,
  }) => {
    await openContractStory(page, `${PROGRESS}02-indeterminate`);
    const bar = page.locator('[role="progressbar"]').first();
    await expect(bar).toHaveAttribute('aria-valuenow', '0');
    const animation = await bar
      .locator('> div')
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(animation, 'indeterminate indicator animates').not.toBe('none');

    await openContractStory(page, `${PROGRESS}06-target-zone`);
    const zones = await progressZones(page);
    expect(zones.length, 'three zone strips').toBe(3);
    for (const zone of zones) {
      expect(Math.abs(zone.leftFraction - 0.6), 'zone starts at 60% of track').toBeLessThanOrEqual(
        0.02
      );
      expect(Math.abs(zone.widthFraction - 0.25), 'zone spans 25% of track').toBeLessThanOrEqual(
        0.02
      );
    }
  });

  test('long label wraps without ever covering the value readout (stress)', async ({ page }) => {
    await openContractStory(page, `${PROGRESS}07-long-label`);
    const bar = page.locator('[role="progressbar"]').first();
    const barBox = await boxOf(bar, 'long-label progress track');
    const value = page.locator('span').filter({ hasText: /^35%$/ });
    const valueBox = await boxOf(value, 'long-label progress value');
    expect(
      Math.abs(valueBox.x + valueBox.width - (barBox.x + barBox.width)),
      'value stays right-aligned beside a long label'
    ).toBeLessThanOrEqual(2);
    const label = page.getByText(/Extracting volatile compounds/);
    await expectNoOverlap(label, value, 'long label vs value readout');
  });
});

test.describe('BT-7 component contracts: cards and resource displays', () => {
  test('RevealCard: Codex counter fits, neighbours sit side by side without overlap', async ({
    page,
  }) => {
    await openContractStory(page, '00-elemental-ui-revealcard--01-common-element');
    await expect(page.getByText('Iron', { exact: true })).toBeVisible();
    const codex = page.locator('span.h-8').filter({ hasText: /Codex 3 \/ 118/ });
    await expectTextFits(codex.locator('span').first(), 'RevealCard Codex counter');
    const neighbours = await labelledBoxes(page, '[aria-label="Nearby elements"] li');
    expect(neighbours.length, 'neighbour badges rendered').toBeGreaterThan(1);
    const sorted = [...neighbours].sort((a, b) => a.box.x - b.box.x);
    for (let i = 1; i < sorted.length; i++) {
      expect(
        boxesOverlap(sorted[i - 1].box, sorted[i].box),
        `neighbours ${sorted[i - 1].label}/${sorted[i].label} must not overlap`
      ).toBe(false);
    }
  });

  test('TimedTaskCard composition: cadence targets, meter tracks, action row keep floors', async ({
    page,
  }) => {
    await openContractStory(
      page,
      '00-elemental-compositions-timedtaskcardwithcadenceboost--01-timed-task-card'
    );
    const boosts = page.getByRole('button', { name: /Boost/ });
    expect(await boosts.count(), 'two task cards').toBe(2);
    for (let i = 0; i < 2; i++) {
      const box = await boxOf(boosts.nth(i), `task card boost ${i}`);
      expect(box.height, `task card boost ${i} touch floor`).toBeGreaterThanOrEqual(
        TOUCH_TARGET_MIN
      );
    }
    const fills = await progressFills(page);
    expect(fills.length, 'one meter per card').toBe(2);
    for (const fill of fills) {
      expect(Math.abs(fill.trackHeight - 8), 'card meter track = h-2 token').toBeLessThanOrEqual(1);
    }
    await expect(page.getByRole('button', { name: 'Reset All' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });

  test('ObjectiveStrip long text truncates intentionally with the full line in title', async ({
    page,
  }) => {
    await openContractStory(page, '00-elemental-ui-objectivestrip--long-text-truncates');
    const strip = page.getByTestId('objective-strip');
    const box = await boxOf(strip, 'ObjectiveStrip');
    expect(box.height, 'ObjectiveStrip min-h-11 floor').toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
    const text = strip.locator('span.flex-1');
    const metrics = await text.evaluate((el) => ({
      truncated: el.scrollWidth > el.clientWidth + 1,
      title: el.getAttribute('title'),
    }));
    expect(metrics.truncated, 'long strip text actually truncates (stress is real)').toBe(true);
    expect(metrics.title).toContain('Travel to Alpha Centauri Proxima Station');
    await expectTextFits(text, 'ObjectiveStrip text');
  });

  test('TradeRow: min-h-14 rows, w-12 symbol tile, quotes contained; real click hit-tests', async ({
    page,
  }) => {
    await openContractStory(page, '00-elemental-ui-traderow--01-row-states');
    const rows = page.locator('[data-testid^="trade-row-"]');
    expect(await rows.count(), 'three market rows').toBe(3);
    for (let i = 0; i < 3; i++) {
      const row = rows.nth(i);
      const box = await boxOf(row, `trade row ${i}`);
      expect(box.height, `trade row ${i} height (min-h-14 token)`).toBeGreaterThanOrEqual(56);
      const tile = await boxOf(row.locator('span.w-12').first(), `trade row ${i} symbol tile`);
      expect(Math.abs(tile.width - 48), 'symbol tile = w-12 token').toBeLessThanOrEqual(1);
    }
    // Two story rows share the Fe testid/quote, so scope everything to the first row.
    const firstRow = rows.nth(0);
    await expectContained(firstRow.getByText('Ask 52 CR'), firstRow, 'ask quote inside its row');
    // Real hit-tested click: throws here if anything covers the row.
    await firstRow.click();
    await expect(firstRow).toBeVisible();
  });

  test('TradeRow stress: seven-digit prices stay inside the row and clear of the name', async ({
    page,
  }) => {
    await openContractStory(page, '00-elemental-ui-traderow--03-stress-row');
    const row = page.getByTestId('trade-row-Es');
    await expectWithinViewport(page, row, 'stress trade row');
    await expectContained(page.getByText('Ask 1234567 CR'), row, 'seven-digit ask inside row');
    await expectContained(page.getByText('Bid 765432 CR'), row, 'six-digit bid inside row');
    await expectNoOverlap(
      row.getByText('Einsteinium', { exact: true }),
      page.getByText('Ask 1234567 CR'),
      'stress row name vs quotes'
    );
    const box = await boxOf(row, 'stress trade row');
    expect(box.height, 'stress row still holds the min-h-14 floor').toBeGreaterThanOrEqual(56);
  });
});

test.describe('BT-7 component contracts: inputs', () => {
  test('Stepper: label is bound to the input, 44px steppers, real entry clamps at max', async ({
    page,
  }) => {
    await openContractStory(page, '00-elemental-ui-inputcontrols--01-stepper-variants');
    const input = page.getByLabel('Quantity', { exact: true });
    await expect(input).toBeVisible();
    const inputBox = await boxOf(input, 'Stepper input');
    expect(inputBox.height, 'Stepper input min-h-[44px]').toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);

    const increment = page.getByRole('button', { name: 'Increment' }).first();
    const decrement = page.getByRole('button', { name: 'Decrement' }).first();
    for (const [name, btn] of [
      ['Increment', increment],
      ['Decrement', decrement],
    ] as const) {
      const box = await boxOf(btn, `Stepper ${name}`);
      expect(box.height, `Stepper ${name} height`).toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
      expect(box.width, `Stepper ${name} width (icon square)`).toBeGreaterThanOrEqual(
        TOUCH_TARGET_MIN
      );
      expect(Math.abs(box.width - box.height), `Stepper ${name} stays square`).toBeLessThanOrEqual(
        1
      );
    }

    await increment.click();
    await expect(input).toHaveValue('11');
    await input.fill('999');
    await expect(input, 'direct entry clamps to the 0-100 bounds').toHaveValue('100');
  });

  test('ToggleSwitch: h-6/w-11 token box, label clear of the switch, real toggle flips', async ({
    page,
  }) => {
    await openContractStory(page, '00-elemental-ui-inputcontrols--02-toggle-switch');
    const toggle = page.getByRole('switch', { name: 'Enable Feature' });
    const box = await boxOf(toggle, 'ToggleSwitch');
    expect(Math.abs(box.height - 24), 'switch height = h-6 token').toBeLessThanOrEqual(1);
    expect(Math.abs(box.width - 44), 'switch width = w-11 token').toBeLessThanOrEqual(1);
    await expectNoOverlap(page.getByText('Enable Feature'), toggle, 'toggle label vs switch');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('On', { exact: true })).toBeVisible();
  });

  test('PillGroup: 44px pills, real selection moves the pressed state', async ({ page }) => {
    await openContractStory(page, '00-elemental-ui-inputcontrols--03-pill-group');
    await expectTouchTargets(page, '[data-state]', 'PillGroup pills');
    const optionB = page.getByRole('radio', { name: 'Option B' });
    await expect(optionB).toHaveAttribute('data-state', 'off');
    await optionB.click();
    await expect(optionB).toHaveAttribute('data-state', 'on');
    await expect(page.getByText('option-b')).toBeVisible();
  });

  test('SearchField: h-10 input takes real keyboard focus and text; clear is a 44px target', async ({
    page,
  }) => {
    await openContractStory(page, '00-elemental-ui-inputcontrols--04-search-field');
    const input = page.getByPlaceholder('Search items...');
    await expect(input).toBeVisible();
    const box = await boxOf(input, 'SearchField input');
    expect(box.height, 'SearchField input = h-10 token').toBeGreaterThanOrEqual(40);
    expect(box.height, 'SearchField input does not balloon past h-10').toBeLessThanOrEqual(41);

    await input.click();
    expect(
      await input.evaluate((el) => el === document.activeElement),
      'SearchField input holds real focus after tap'
    ).toBe(true);
    await input.fill('iron');
    await expect(page.getByText('Current:')).toContainText('iron');
    await expectTouchTargets(page, 'button', 'SearchField clear button', { square: true });
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(input).toHaveValue('');
  });

  test('FileInput: trigger keeps the 44px floor; native picker stays hidden', async ({ page }) => {
    await openContractStory(page, '00-elemental-ui-inputcontrols--05-file-input');
    const triggers = page.getByRole('button', { name: 'Import Save' });
    expect(await triggers.count()).toBeGreaterThan(0);
    const box = await boxOf(triggers.first(), 'FileInput trigger');
    expect(box.height, 'FileInput trigger height').toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
    await expect(page.locator('input[type="file"]').first()).toBeHidden();
  });
});

test.describe('BT-7 component contracts: modal and sheet', () => {
  test('standard dialog: contained, one 44px close affordance, primary reachable', async ({
    page,
  }) => {
    await openContractStory(page, `${MODAL}03-alert`);
    const dialog = page.getByRole('dialog');
    await expectWithinViewport(page, dialog, 'standard dialog');
    const closes = page.getByRole('button', { name: 'Close' });
    expect(await closes.count(), 'exactly one close affordance').toBe(1);
    const closeBox = await boxOf(closes.first(), 'dialog close');
    expect(closeBox.height, 'dialog close height').toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
    expect(closeBox.width, 'dialog close width').toBeGreaterThanOrEqual(TOUCH_TARGET_MIN);
    await expectVisibleWithoutScrolling(
      page.getByRole('button', { name: 'Continue' }),
      'standard dialog primary action'
    );
  });

  test('explicit-dismiss dialog: no close affordance, primary reachable, body scrolls', async ({
    page,
  }) => {
    await openContractStory(page, `${MODAL}02-explicit-dismiss`);
    const dialog = page.getByRole('dialog');
    await expectWithinViewport(page, dialog, 'explicit-dismiss dialog');
    expect(
      await page.getByRole('button', { name: 'Close' }).count(),
      'explicitDismiss renders no close affordance'
    ).toBe(0);
    await expectVisibleWithoutScrolling(
      page.getByRole('button', { name: 'Confirm' }),
      'explicit-dismiss primary action'
    );
    const overflowY = await dialog.evaluate((el) => getComputedStyle(el).overflowY);
    expect(overflowY, 'dialog body is the permitted internal scroll region').toBe('auto');
  });

  test('variants dock correctly: centered gutter, takeover fill, sheet bottom-docked', async ({
    page,
  }) => {
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    if (!viewport) return;

    await openContractStory(page, `${MODAL}05-centered`);
    const centered = await boxOf(page.getByRole('dialog'), 'centered dialog');
    expect(
      Math.abs(centered.width - (viewport.width - 32)),
      'centered dialog = phone gutter token'
    ).toBeLessThanOrEqual(2);
    expect(Math.abs(centered.x - 16), 'centered dialog left gutter').toBeLessThanOrEqual(2);

    await openContractStory(page, `${MODAL}04-takeover`);
    const takeover = await boxOf(page.getByRole('dialog'), 'takeover dialog');
    expect(Math.abs(takeover.width - viewport.width), 'takeover fills width').toBeLessThanOrEqual(
      1
    );
    expect(
      Math.abs(takeover.height - viewport.height),
      'takeover fills height'
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(takeover.x), 'takeover flush left').toBeLessThanOrEqual(1);
    expect(Math.abs(takeover.y), 'takeover flush top').toBeLessThanOrEqual(1);

    await openContractStory(page, `${MODAL}06-sheet`);
    const sheet = await boxOf(page.getByRole('dialog'), 'sheet dialog');
    expect(Math.abs(sheet.x), 'sheet flush left').toBeLessThanOrEqual(1);
    expect(Math.abs(sheet.width - viewport.width), 'sheet full width').toBeLessThanOrEqual(1);
    expect(
      Math.abs(sheet.y + sheet.height - viewport.height),
      'sheet docks to bottom edge'
    ).toBeLessThanOrEqual(1);
    await expectVisibleWithoutScrolling(
      page.getByRole('button', { name: 'Continue' }),
      'sheet primary action'
    );
  });

  test('long modal copy: sheet stays contained and scrolls; primary reachable inside it', async ({
    page,
  }) => {
    await openContractStory(page, `${MODAL}07-long-content`);
    const dialog = page.getByRole('dialog');
    await expectWithinViewport(page, dialog, 'long-content dialog');
    const scrollable = await dialog.evaluate(
      (el) => getComputedStyle(el).overflowY === 'auto' && el.scrollHeight > el.clientHeight + 1
    );
    expect(scrollable, 'long copy overflows into the dialog scroll region (stress is real)').toBe(
      true
    );
    const primary = page.getByRole('button', { name: 'Confirm departure' });
    await primary.scrollIntoViewIfNeeded();
    await expectWithinViewport(page, primary, 'long-content primary after internal scroll');
  });
});

test('BT-7 negative controls: mutated DOM is rejected by the contracts', async ({ page }) => {
  await openContractStory(page, `${BUTTON}01-default-primary`);
  const button = page.getByRole('button', { name: 'Primary Action' });
  await button.evaluate((el) => {
    el.style.height = '20px';
    el.style.minHeight = '20px';
  });
  await expect(expectTouchTargets(page, 'button', 'mutated button')).rejects.toThrow(
    /touch-target height/
  );

  await openContractStory(page, `${BADGE}04-long-label`);
  const text = page
    .locator('span.h-8')
    .filter({ hasText: 'Route compromised' })
    .locator('span')
    .first();
  await text.evaluate((el) => el.removeAttribute('title'));
  const detail = await clippedTextDetail(text);
  expect(detail, 'truncation without a full-value carrier is reported').toContain('intentional');
});
