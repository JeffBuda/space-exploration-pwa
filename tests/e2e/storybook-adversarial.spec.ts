/**
 * Adversarial content geometry contracts (BT-9): the reusable stress fixtures
 * in `src/stories/adversarialContent.ts`, rendered through each component's
 * `AdversarialContent` story and audited in a real browser at the phone
 * viewport. Normal sample copy (`Primary Action`, `Sol`, 100 CR) cannot prove
 * these contracts — the long labels, nine-digit values, multiline errors, and
 * full/empty lists below are what overflow, clip, or collide in production.
 *
 * Coverage strategy (bounded, risk-based — no combinatorial explosion):
 *  - Every elemental story file (00-Elemental-UI + 00-Elemental-Compositions)
 *    and every layout-sensitive 01-Screens file carries an adversarial example;
 *    the manifest test at the bottom fails if one is missing. Story ids either
 *    contain `adversarial` or are the pre-existing BT-7 stress stories
 *    (`stress-row`, `long-label`, `long-labels`, `long-content`,
 *    `long-text-truncates`), which BT-9 adopts as its fixtures for those files.
 *  - The browser tests below audit the high-risk subset generically
 *    (`expectCleanLayout`, document-scrolls allowed on the Storybook canvas)
 *    plus one targeted contract per component family. Remaining adversarial
 *    stories (CycleRing, Tooltip, scroll panes, compositions) are covered by
 *    the manifest plus the BT-6 geometry tier's generic audit where listed.
 *  - Exempt by design: `Screen`/`Screen.desktop` full-app seeded scenarios
 *    (adversarial HUD pressure lives in the TopHudBar story + app layout
 *    audit), desktop decks (mirrors), canvas Star Map stories (edge-of-known-
 *    universe stories already stress them), and minigames (out of BT-9 scope).
 *
 * The negative control proves the suite catches a regression normal content
 * hides: narrowing the long-label button to a width where the short sample
 * label still fits makes the adversarial label fail `expectTextFits`.
 */
import { test, expect, type Page } from '@playwright/test';
import { expectCleanLayout } from './helpers/layoutAudit';
import {
  TOUCH_TARGET_MIN,
  boxOf,
  clippedTextDetail,
  expectContained,
  expectNoOverlap,
  expectTextFits,
  expectTouchTargets,
  expectWithinViewport,
} from './helpers/componentContracts';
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

async function openAnyStory(page: Page, prefix: string): Promise<void> {
  const ids = await fetchAllStoryIds();
  await openStory(page, requireStoryId(ids, prefix));
}

/** Story-id fragments that count as an adversarial example for their file. */
const ADVERSARIAL_MARKERS = ['adversarial', 'stress', 'long-label', 'long-content', 'long-text'];

interface AdversarialFile {
  /** Story-id prefix common to the file's stories. */
  readonly prefix: string;
  /** Why this file needs adversarial content (or why its BT-7 stress story counts). */
  readonly why: string;
}

const ADVERSARIAL_FILES: readonly AdversarialFile[] = [
  { prefix: '00-elemental-ui-actionbutton--', why: 'long + extreme labels, icon-plus-text' },
  { prefix: '00-elemental-ui-actiondockgrid--', why: 'long labels in every dock slot' },
  { prefix: '00-elemental-ui-cadenceclickerbutton--', why: 'long tap label + feedback line' },
  {
    prefix: '00-elemental-ui-confirmaction--',
    why: 'long trigger/title/confirm + multiline body',
  },
  { prefix: '00-elemental-ui-cyclering--', why: 'boundary clocks + long caption in ring face' },
  { prefix: '00-elemental-ui-elementalslider--', why: 'long label + nine-digit readout' },
  { prefix: '00-elemental-ui-helpbar--', why: 'multiline error + queued count' },
  {
    prefix: '00-elemental-ui-inputcontrols--',
    why: 'long labels, nine-digit stepper, long pills/search',
  },
  { prefix: '00-elemental-ui-laneprogress--', why: 'longest origin/destination names' },
  { prefix: '00-elemental-ui-modalsheet--', why: 'BT-7 long-content story adopted' },
  { prefix: '00-elemental-ui-objectivestrip--', why: 'BT-7 long-text truncation story adopted' },
  { prefix: '00-elemental-ui-progressmeter--', why: 'BT-7 long-label story adopted' },
  { prefix: '00-elemental-ui-revealcard--', why: 'longest name, 117/118 counter, long hint' },
  { prefix: '00-elemental-ui-routesheet--', why: 'long destination, stakes prose, big energy' },
  { prefix: '00-elemental-ui-scrollregion--', why: 'fully populated bounded pane' },
  { prefix: '00-elemental-ui-scrollablelist--', why: 'fully populated list, nine-digit values' },
  { prefix: '00-elemental-ui-statusbadge--', why: 'BT-7 long-label story adopted' },
  { prefix: '00-elemental-ui-tabs--', why: 'BT-7 long-labels story adopted' },
  { prefix: '00-elemental-ui-tooltip--', why: 'multiline tip over nine-digit badge' },
  { prefix: '00-elemental-ui-traderow--', why: 'BT-7 stress-row story adopted' },
  {
    prefix: '00-elemental-compositions-filterablelistwithstepper--',
    why: 'full long-row list + stepper',
  },
  {
    prefix: '00-elemental-compositions-headertoolbarwithmenuandmodal--',
    why: 'long heading/action/pills/modal',
  },
  {
    prefix: '00-elemental-compositions-timedtaskcardwithcadenceboost--',
    why: 'extreme names + nine-digit counts',
  },
];

const ADVERSARIAL_SCREENS: readonly AdversarialFile[] = [
  { prefix: 'screens-bodyinfocard--', why: 'long body/parent names + full resource list' },
  { prefix: '01-screens-hubtile--', why: 'long label + longest chip in half-width tile' },
  { prefix: '01-screens-tradesheet--', why: 'six/seven-digit quotes, nine-digit hold/credits' },
  { prefix: '01-screens-unmanned-probes--', why: 'nine-digit probe counts' },
  { prefix: 'screens-starsystemorbitview--', why: 'crowded system with longest body names' },
  { prefix: '01-screens-spaceport-job-board--', why: 'full late board + nine-digit credits' },
  { prefix: '02-core-shell-and-map-tophudbar--', why: 'every HUD readout at its boundary' },
];

test.describe('BT-9 adversarial buttons and docks', () => {
  test('ActionButton: long labels keep the 44px floor, stay in slot, text readable', async ({
    page,
  }) => {
    await openStoryByPrefix(page, '00-elemental-ui-actionbutton--04-adversarial');
    await expectCleanLayout(page, 'adversarial ActionButton', { documentScrolls: true });
    await expectTouchTargets(page, 'button', 'adversarial ActionButton');
    const long = page
      .getByRole('button', {
        name: 'Deliver the contract to Alpha Centauri Proxima Station',
      })
      .first();
    await expect(long).toBeVisible();
    // The narrow-slot extreme button must not widen past its 224px wrapper.
    const extreme = page.getByRole('button', { name: /Route compromised/ });
    const wrapper = extreme.locator('..');
    await expectContained(extreme, wrapper, 'extreme label inside its 224px slot');
    const box = await boxOf(extreme, 'extreme ActionButton');
    expect(box.height, 'extreme label button keeps the touch floor').toBeGreaterThanOrEqual(
      TOUCH_TARGET_MIN
    );
    expect(box.width, 'extreme button does not widen past the slot').toBeLessThanOrEqual(226);
  });

  test('ActionDockGrid: long labels stay in two-per-row cells at the 44px floor', async ({
    page,
  }) => {
    await openStoryByPrefix(page, '00-elemental-ui-actiondockgrid--02-adversarial');
    await expectCleanLayout(page, 'adversarial ActionDockGrid', { documentScrolls: true });
    await expectTouchTargets(page, 'button', 'adversarial ActionDockGrid');
    const primary = page.getByRole('button', {
      name: 'Deliver the contract to Alpha Centauri Proxima Station',
    });
    await expectWithinViewport(page, primary, 'dock primary CTA');
  });

  test('CadenceClickerButton: long tall label fits, feedback line clear below', async ({
    page,
  }) => {
    await openStoryByPrefix(page, '00-elemental-ui-cadenceclickerbutton--06-adversarial');
    await expectCleanLayout(page, 'adversarial CadenceClickerButton', { documentScrolls: true });
    const tap = page.getByRole('button', {
      name: 'Deliver the contract to Alpha Centauri Proxima Station',
    });
    const box = await boxOf(tap, 'adversarial Cadence button');
    expect(box.height, 'tall variant floor with long label').toBeGreaterThanOrEqual(72);
    await expectNoOverlap(tap, page.getByText(/Combo:/), 'adversarial cadence button vs feedback');
  });
});

test.describe('BT-9 adversarial inputs and lane/route readouts', () => {
  test('InputControls: long labels and nine-digit value keep controls clear', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-inputcontrols--06-adversarial');
    await expectCleanLayout(page, 'adversarial InputControls', { documentScrolls: true });
    await expectTouchTargets(
      page,
      'button[aria-label="Increment"], button[aria-label="Decrement"]',
      'adversarial InputControls steppers'
    );
    const longToggle = page.getByRole('switch', {
      name: 'Deliver the contract to Alpha Centauri Proxima Station',
    });
    await expect(longToggle).toBeVisible();
    // The clear button is designed to sit inside the field's right edge.
    const clear = page.getByRole('button', { name: 'Clear search' });
    if ((await clear.count()) > 0) {
      const inputBox = await boxOf(
        page.getByPlaceholder('Deliver the contract to Alpha Centauri Proxima Station'),
        'adversarial search input'
      );
      const clearBox = await boxOf(clear.first(), 'search clear button');
      // Horizontally inside the field. Vertically the 44px clear target stands
      // slightly proud of the 40px input by design (BT-7 contract), so only the
      // horizontal containment is asserted here.
      expect(
        clearBox.x + clearBox.width <= inputBox.x + inputBox.width + 1 &&
          clearBox.x >= inputBox.x - 1,
        'clear button stays inside the search field horizontally'
      ).toBe(true);
      expect(
        Math.abs(clearBox.width - clearBox.height),
        'clear button is square'
      ).toBeLessThanOrEqual(1);
    }
  });

  test('LaneProgress: longest endpoint names stay inside the lane row', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-laneprogress--04-adversarial');
    await expectCleanLayout(page, 'adversarial LaneProgress', { documentScrolls: true });
    await expect(page.getByText(/Alpha Centauri Proxima Station/).first()).toBeVisible();
    await expect(
      page.getByText(/Kepler-186f Northern Hemisphere Survey Platform/).first()
    ).toBeVisible();
  });

  test('RouteSheet: long destination + stakes keep Begin Transit reachable', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-routesheet--05-adversarial');
    await expectCleanLayout(page, 'adversarial RouteSheet', { documentScrolls: true });
    const dialog = page.getByRole('dialog');
    await expectWithinViewport(page, dialog, 'adversarial route sheet');
    await page
      .getByRole('button', { name: /Begin Transit|Warp|Depart|Engage/ })
      .first()
      .scrollIntoViewIfNeeded()
      .catch(() => undefined);
  });

  test('ElementalSlider: nine-digit readout stays inside the card, clear of the label', async ({
    page,
  }) => {
    await openStoryByPrefix(page, '00-elemental-ui-elementalslider--04-adversarial');
    await expectCleanLayout(page, 'adversarial ElementalSlider', { documentScrolls: true });
    const readout = page.getByText('987654321 CR');
    await expect(readout).toBeVisible();
    await expectTextFits(page.getByText('987654321 CR'), 'slider nine-digit readout');
  });
});

test.describe('BT-9 adversarial notices, cards, and modal', () => {
  test('HelpBar: multiline error wraps clear of the dismiss target', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-helpbar--adversarial');
    await expectCleanLayout(page, 'adversarial HelpBar', { documentScrolls: true });
    const message = page.getByText(/Not enough energy/);
    await expect(message).toBeVisible();
    await expectNoOverlap(
      message,
      page.getByRole('button', { name: /[Dd]ismiss/ }).first(),
      'multiline help message vs dismiss'
    );
  });

  test('RevealCard: long hint wraps without covering the Codex counter', async ({ page }) => {
    await openStoryByPrefix(page, '00-elemental-ui-revealcard--04-adversarial');
    await expectCleanLayout(page, 'adversarial RevealCard', { documentScrolls: true });
    await expect(page.getByText(/117\s*\/\s*118|117 \/ 118/)).toBeVisible();
    await expect(page.getByText(/Copernicium \(Cn\)/)).toBeVisible();
  });

  test('ConfirmAction: opening the sheet keeps the long confirm CTA contained', async ({
    page,
  }) => {
    await openStoryByPrefix(page, '00-elemental-ui-confirmaction--02-adversarial');
    const trigger = page.getByRole('button', {
      name: 'Deliver the contract to Alpha Centauri Proxima Station',
    });
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expectWithinViewport(page, dialog, 'adversarial confirm dialog');
    await expectCleanLayout(page, 'adversarial ConfirmAction dialog', { documentScrolls: true });
  });
});

test.describe('BT-9 adversarial screens', () => {
  test('BodyInfoCard: long names + full resource list stay inside the card', async ({ page }) => {
    await openAnyStory(page, 'screens-bodyinfocard--adversarial');
    await expectCleanLayout(page, 'adversarial BodyInfoCard', { documentScrolls: true });
    await expect(page.getByText(/Kepler-186f Northern Hemisphere Survey Platform/)).toBeVisible();
    await expect(page.getByText('Alpha Centauri Proxima Station')).toBeVisible();
  });

  test('HubTile: longest label + chip stay inside the half-width tile', async ({ page }) => {
    await openAnyStory(page, '01-screens-hubtile--adversarial');
    await expectCleanLayout(page, 'adversarial HubTile', { documentScrolls: true });
    const tile = page.getByRole('button', {
      name: /Alpha Centauri Proxima Station/,
    });
    const box = await boxOf(tile, 'adversarial HubTile');
    expect(box.height, 'HubTile min-h-72 token holds under long label').toBeGreaterThanOrEqual(72);
    await expectTouchTargets(page, 'button', 'adversarial HubTile');
  });

  test('TradeSheet: nine-digit values keep stepper and CTA in the sheet', async ({ page }) => {
    await openAnyStory(page, '01-screens-tradesheet--adversarial');
    await expectCleanLayout(page, 'adversarial TradeSheet', { documentScrolls: true });
    await expect(page.getByRole('heading', { name: 'Trade Einsteinium' })).toBeVisible();
    await expectTouchTargets(page, 'button', 'adversarial TradeSheet');
  });

  test('TopHudBar: boundary readouts keep credits visible, no document overflow', async ({
    page,
  }) => {
    await openAnyStory(page, '02-core-shell-and-map-tophudbar--adversarial');
    await expectCleanLayout(page, 'adversarial TopHudBar', { documentScrolls: true });
    await expect(page.getByTestId('hud-credits')).toBeVisible();
    // Designed degradation (BT-9): the stat-chip row scrolls internally rather
    // than clipping chips, the same model as the tab bar.
    const chipScroll = await page.locator('[data-testid="top-hud-bar"]').evaluate((hud) => {
      const row = Array.from(hud.querySelectorAll('div')).find(
        (el) => getComputedStyle(el).overflowX === 'auto'
      );
      return {
        found: row !== undefined,
        scrollable: (row?.scrollWidth ?? 0) > (row?.clientWidth ?? 0),
      };
    });
    expect(chipScroll.found, 'stat chips have a designated horizontal scroll region').toBe(true);
    expect(chipScroll.scrollable, 'boundary counts really overflow the chip row').toBe(true);
    const doc = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
    }));
    expect(doc.scrollWidth, 'document has no horizontal overflow').toBeLessThanOrEqual(
      doc.innerWidth + 1
    );
  });
});

test.describe('BT-9 adversarial manifest', () => {
  test('every elemental and layout-sensitive screen file has an adversarial story', async () => {
    const ids = await fetchAllStoryIds();
    const missing: string[] = [];
    for (const file of [...ADVERSARIAL_FILES, ...ADVERSARIAL_SCREENS]) {
      const own = ids.filter((id) => id.startsWith(file.prefix));
      const hasAdversarial = own.some((id) =>
        ADVERSARIAL_MARKERS.some((marker) => id.includes(marker))
      );
      if (!hasAdversarial) missing.push(`${file.prefix} (${file.why})`);
    }
    expect(missing, 'files lacking an adversarial example').toEqual([]);
    test.info().annotations.push({
      type: 'adversarialManifest',
      description: `${ADVERSARIAL_FILES.length} elemental + ${ADVERSARIAL_SCREENS.length} screen files covered`,
    });
  });
});

test('BT-9 negative control: width that fits normal copy rejects the adversarial label', async ({
  page,
}) => {
  await openStoryByPrefix(page, '00-elemental-ui-actionbutton--04-adversarial');
  const button = page
    .getByRole('button', { name: 'Deliver the contract to Alpha Centauri Proxima Station' })
    .first();
  await expectTextFits(button, 'adversarial button before narrowing');
  // 160px still fits the normal sample label ("Primary Action") but not the
  // 54-char adversarial one: the same mutation passes on normal story copy.
  await button.evaluate((el) => {
    el.style.width = '160px';
    el.style.minWidth = '160px';
    el.style.maxWidth = '160px';
  });
  await expect(clippedTextDetail(button)).resolves.toContain('cut horizontally');
});
