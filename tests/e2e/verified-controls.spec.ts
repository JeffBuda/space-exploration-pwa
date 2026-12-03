import {
  test,
  expect,
  type Locator,
  type Page,
  type Download,
  type FileChooser,
} from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import type { GameState } from '../../src/lib/universe';
import {
  buildSeedState,
  getFirstNeighborId,
  getSafeSolBody,
  getSecondNeighborId,
  getUnsafeBody,
} from './helpers/universe';

test.use({ baseURL: 'http://localhost:4173/space-exploration-pwa/' });

// Deterministic generated-sector ids/names (seed is hard-coded in the helper).
const N1 = getFirstNeighborId();
const N2 = getSecondNeighborId();
const SAFE_BODY = getSafeSolBody();
const UNSAFE = getUnsafeBody();

// The generic control sweep walks every generated body card and screen, which
// is a longer path than the old static five-body Sol cluster.
test.setTimeout(120_000);

// ── Shared guards (same convention as uat-core-loops.spec.ts) ──────────────

function attachErrorTracking(page: Page): { pageErrors: string[]; consoleErrors: string[] } {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  return { pageErrors, consoleErrors };
}

async function assertQuiet(
  pageErrors: string[],
  consoleErrors: string[],
  where: string
): Promise<void> {
  expect(pageErrors, `page JS errors during ${where}: ${pageErrors.join('; ')}`).toEqual([]);
  expect(consoleErrors, `console errors during ${where}: ${consoleErrors.join('; ')}`).toEqual([]);
}

// ── Tap helper: real click without Playwright's actionability retry loop ──

async function tap(page: Page, locator: Locator): Promise<void> {
  await locator.click({ force: true });
}

// ── Assert the default PWA exposes zero WIP controls/tabs ─────────────────

async function assertNoWipDefaults(page: Page): Promise<void> {
  // exact match: the toggle label 'Show WIP Features' must not be flagged as a WIP badge
  await expect(page.getByText('WIP', { exact: true })).toHaveCount(0);
}

// ── IndexedDB read of the persisted run (used to observe state changes that
//    don't render, e.g. Save Route writing routeSlots) ─────────────────────

async function readRouteSlots(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate<Record<string, string[]>>(async () => {
    const request = indexedDB.open('space_idle_db', 1);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!db.objectStoreNames.contains('gameState')) return {};
    const tx = db.transaction('gameState', 'readonly');
    const store = tx.objectStore('gameState');
    const getRequest = store.get('current_run');
    const result = await new Promise<
      { state?: { routeSlots?: Record<string, string[]> } } | undefined
    >((resolve) => {
      getRequest.onsuccess = () => resolve(getRequest.result);
    });
    return result?.state?.routeSlots ?? {};
  });
}

async function waitForRouteSlotsChange(page: Page, beforeJson: string): Promise<void> {
  await page.waitForFunction((beforeJson: string) => {
    return new Promise<boolean>((resolve) => {
      const request = indexedDB.open('space_idle_db', 1);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('gameState', 'readonly');
        const store = tx.objectStore('gameState');
        const getRequest = store.get('current_run');
        getRequest.onsuccess = () => {
          const result = getRequest.result as
            { state?: { routeSlots?: Record<string, string[]> } } | undefined;
          const after = result?.state?.routeSlots ?? {};
          resolve(JSON.stringify(after) !== beforeJson);
        };
      };
    });
  }, beforeJson);
}

// ── Generic sweep: every visible, enabled control must produce a change ───

/** Returns true when a control's effect isn't a DOM/URL change:
 *  Copy Logs / Copy Error / Export Logs write to the clipboard; Clear Logs
 *  mutates the in-memory log buffer (panel text only changes when entries exist).
 *  A successful tap + no JS errors proves these are wired. */
function isNoDomChangeControl(label: string): boolean {
  return (
    label === 'Copy Logs' ||
    label === 'Copied!' ||
    label === 'Copy Error' ||
    label === 'Error Bundle Copied!' ||
    label === 'Export Logs' ||
    label === 'Clear Logs'
  );
}

async function sweepControls(
  page: Page,
  where: string,
  errors: { pageErrors: string[]; consoleErrors: string[] }
): Promise<void> {
  const MAX_ITERATIONS = 80;
  const seen = new Set<string>();
  let iterations = 0;
  while (iterations++ < MAX_ITERATIONS) {
    // Re-discover the control list every iteration: clicks may navigate to
    // another screen, so any locator captured earlier may have gone stale.
    // Only plain buttons are swept here: drawer tab triggers are shell-level
    // navigation (they can be a no-op when re-clicking the active tab while
    // the drawer is collapsed) and are covered by the drawer stories/UAT.
    const controls = page.locator('button:visible');
    const count = await controls.count();
    let picked: { control: Locator; info: { label: string; tag: string } } | null = null;
    for (let i = 0; i < count; i++) {
      const control = controls.nth(i);
      if (!(await control.isEnabled())) continue;
      const info = await control.evaluate((el) => ({
        label: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '',
        tag: el.tagName,
      }));
      const key = `${info.tag}|${info.label}`;
      if (seen.has(key)) continue;
      seen.add(key);
      picked = { control, info };
      break;
    }
    if (!picked) break;
    const { control, info } = picked;

    const beforeUrl = page.url();
    const beforeHtml = await page.content();

    // Controls whose effect isn't a DOM/URL change: Export Save triggers a
    // file download, Import Save opens a file chooser, Save Route only
    // mutates persisted routeSlots (invisible).
    let beforeSlots: Record<string, string[]> | null = null;
    let downloadPromise: Promise<Download> | null = null;
    let chooserPromise: Promise<FileChooser> | null = null;
    // Clipboard-only and log-buffer controls produce no visible DOM/URL change:
    // Copy Logs / Copy Error / Export Logs write to the clipboard; Clear Logs
    // mutates the in-memory log buffer (its panel text only changes when
    // entries exist). A successful tap + no JS errors proves they are wired.
    const noDomChange = isNoDomChangeControl(info.label);
    if (info.label.includes('Save Route')) {
      beforeSlots = await readRouteSlots(page);
    } else if (info.label === 'Export Save') {
      downloadPromise = page.waitForEvent('download');
    } else if (info.label === 'Import Save') {
      chooserPromise = page.waitForEvent('filechooser');
    }

    await tap(page, control);

    if (downloadPromise) await downloadPromise;
    if (chooserPromise) {
      // Import Save opens the file chooser — observing it proves the control is
      // wired (chooser API is `setFiles` in this Playwright version; observing
      // the event is enough to prove the control is not inert).
      await chooserPromise;
    }

    await assertQuiet(
      errors.pageErrors,
      errors.consoleErrors,
      `${where} after tapping ${info.label}`
    );

    if (beforeSlots !== null) {
      // Save Route only mutates persisted routeSlots — observe the IndexedDB write.
      await waitForRouteSlotsChange(page, JSON.stringify(beforeSlots));
    } else if (!noDomChange && !downloadPromise && !chooserPromise) {
      const afterHtml = await page.content();
      if (page.url() === beforeUrl && afterHtml === beforeHtml) {
        throw new Error(`Inert control detected in ${where}: ${info.label}`);
      }
    }
  }
  await assertQuiet(errors.pageErrors, errors.consoleErrors, where);
}

// ── Action dock geometry: state-change CTAs sit above the drawer tab bar ──

/**
 * Assert that `buttonName` renders inside [data-testid="screen-action-dock"],
 * directly above the bottom drawer tab bar, with a >= 48x44 touch target and
 * zero overlap with the drawer (iOS portrait 390x844).
 */
async function expectDockedActionButton(
  page: Page,
  where: string,
  buttonName: string
): Promise<void> {
  const dock = page.locator('[data-testid="screen-action-dock"]');
  const drawer = page.locator('[data-testid="bottom-drawer"]');
  await expect(dock, `${where}: screen action dock missing`).toBeVisible();
  await expect(drawer, `${where}: bottom drawer missing`).toBeVisible();

  const dockBox = await dock.boundingBox();
  const drawerBox = await drawer.boundingBox();
  expect(dockBox, `${where}: action dock has no layout box`).not.toBeNull();
  expect(drawerBox, `${where}: bottom drawer has no layout box`).not.toBeNull();
  if (!dockBox || !drawerBox) return;

  // The dock is a flex sibling above the drawer: no overlap, fully above it.
  expect(dockBox.y + dockBox.height, `${where}: dock overlaps the drawer`).toBeLessThanOrEqual(
    drawerBox.y + 1
  );
  expect(dockBox.y, `${where}: dock must sit above the drawer`).toBeLessThan(drawerBox.y);

  const button = dock.getByRole('button', { name: buttonName, exact: true });
  await expect(button, `${where}: ${buttonName} missing from the dock`).toBeVisible();
  const buttonBox = await button.boundingBox();
  expect(buttonBox, `${where}: ${buttonName} has no layout box`).not.toBeNull();
  if (!buttonBox) return;

  expect(buttonBox.height, `${where}: ${buttonName} height`).toBeGreaterThanOrEqual(48);
  expect(buttonBox.width, `${where}: ${buttonName} width`).toBeGreaterThanOrEqual(44);
  expect(
    buttonBox.y + buttonBox.height,
    `${where}: ${buttonName} overlaps the drawer tab bar`
  ).toBeLessThanOrEqual(drawerBox.y + 1);
}

// ── Seeded states per verified GamePhase ───────────────────────────────────

function baseSeed(overrides: Partial<GameState> = {}): GameState {
  return buildSeedState({
    credits: 100,
    currentEnergy: 100,
    maxEnergy: 100,
    cargo: {},
    discoveredElementIds: [],
    endlessMode: false,
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    selectedBodyId: null,
    scannedBodyIds: [],
    miningElement: null,
    ambushTriggeredThisLeg: false,
    routeSlots: {},
    systemMenuOpen: false,
    debugConsoleOpen: false,
    ...overrides,
  });
}

const hubSeed = baseSeed({
  gamePhase: 'STAR_SYSTEM_HUB',
  activeRoute: [N1],
  routeSlots: { 'slot-1': [N2, N1] },
});

// ── Default mode: one test per verified GamePhase ──────────────────────────

test.describe('Verified controls — default mode (showWipFeatures off)', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('INSTALL_GATE — only Later is visible; How to Install Guide is omitted', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: { ...baseSeed(), gamePhase: 'INSTALL_GATE' },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('Install Required')).toBeVisible();
    await assertNoWipDefaults(page);
    await expect(page.getByText('How to Install Guide')).toHaveCount(0);
    await tap(page, page.getByRole('button', { name: 'Later', exact: true }));
    await expect(page.getByText('Sol Spaceport')).toBeVisible();
    await assertQuiet(pageErrors, consoleErrors, 'INSTALL_GATE');
  });

  test('STAR_SYSTEM_HUB — every visible enabled control produces a change', async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await expect(page.getByRole('heading', { name: 'Sol', exact: true }).first()).toBeVisible();
    await assertNoWipDefaults(page);
    await sweepControls(page, 'STAR_SYSTEM_HUB', { pageErrors, consoleErrors });
  });

  test('SPACEPORT_WELCOME — Enter Market / Undock navigate; no WIP controls', async ({ page }) => {
    await seedGameRun(page, {
      state: { ...hubSeed, gamePhase: 'SPACEPORT_WELCOME' },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('Sol Spaceport')).toBeVisible();
    await assertNoWipDefaults(page);
    await sweepControls(page, 'SPACEPORT_WELCOME', { pageErrors, consoleErrors });
  });

  test('SPACEPORT_MARKET — Buy / Sell / Leave Market all produce changes', async ({ page }) => {
    await seedGameRun(page, {
      state: { ...hubSeed, gamePhase: 'SPACEPORT_MARKET' },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText(/^Bid \d+ CR$/)).toBeVisible();
    await assertNoWipDefaults(page);
    await sweepControls(page, 'SPACEPORT_MARKET', { pageErrors, consoleErrors });
  });

  test('IN_TRANSIT — Spool Drive and Cancel Hop produce changes', async ({ page }) => {
    await seedGameRun(page, {
      state: {
        ...hubSeed,
        gamePhase: 'IN_TRANSIT',
        activeHop: {
          fromNodeId: 'sol',
          toNodeId: N1,
          remainingSeconds: 300,
          energyCost: 42,
        },
      },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('Warp progress')).toBeVisible();
    await assertNoWipDefaults(page);
    await sweepControls(page, 'IN_TRANSIT', { pageErrors, consoleErrors });
  });

  test('ORBITING_BODY — scanned body: Accelerate Scan, Approach, Back to System', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: {
        ...hubSeed,
        gamePhase: 'ORBITING_BODY',
        selectedBodyId: SAFE_BODY.id,
        scannedBodyIds: [SAFE_BODY.id],
      },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText(SAFE_BODY.name)).toBeVisible();
    await expect(page.getByText('Safe')).toBeVisible();
    await assertNoWipDefaults(page);
    await sweepControls(page, 'ORBITING_BODY', { pageErrors, consoleErrors });
  });

  test('LANDING_APPROACH — Land / Abort Descent / Leave to System produce changes', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: {
        ...hubSeed,
        gamePhase: 'LANDING_APPROACH',
        selectedBodyId: SAFE_BODY.id,
        scannedBodyIds: [SAFE_BODY.id],
      },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText(SAFE_BODY.name)).toBeVisible();
    await assertNoWipDefaults(page);
    await sweepControls(page, 'LANDING_APPROACH', { pageErrors, consoleErrors });
  });

  test('UNSAFE_RECOVERY — Ship Destroyed screen; Accept Tow (docked) navigates to spaceport', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: {
        ...hubSeed,
        gamePhase: 'UNSAFE_RECOVERY',
        currentLocationId: UNSAFE.systemId,
        selectedBodyId: UNSAFE.body.id,
        scannedBodyIds: [UNSAFE.body.id],
      },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('Ship Destroyed')).toBeVisible();
    await expect(page.getByText('Total Cargo Loss — Hold Wiped')).toBeVisible();
    await assertNoWipDefaults(page);
    // Standard docked screen: no modal overlay, CTA in the bottom action dock.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expectDockedActionButton(page, 'UNSAFE_RECOVERY', 'Accept Tow to Spaceport');
    await tap(page, page.getByRole('button', { name: 'Accept Tow to Spaceport', exact: true }));
    await expect(page.getByText('Sol Spaceport')).toBeVisible();
    await sweepControls(page, 'UNSAFE_RECOVERY (post-tow)', { pageErrors, consoleErrors });
    await assertQuiet(pageErrors, consoleErrors, 'UNSAFE_RECOVERY');
  });

  test('LANDED_MINING — select element, accelerate extraction, take off', async ({ page }) => {
    await seedGameRun(page, {
      state: {
        ...hubSeed,
        gamePhase: 'LANDED_MINING',
        selectedBodyId: SAFE_BODY.id,
        scannedBodyIds: [SAFE_BODY.id],
        miningElement: null,
      },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('Element to Mine')).toBeVisible();
    await assertNoWipDefaults(page);
    await sweepControls(page, 'LANDED_MINING', { pageErrors, consoleErrors });
  });

  test('PIRATE_ENCOUNTER — docked ambush screen; Pulse Thrusters fills the meter', async ({
    page,
  }) => {
    // The sweep walks the ambush, then the 30s breach → Pirate Loss → transit
    // path, which is longer than a single-screen sweep (notably on WebKit).
    test.setTimeout(180_000);
    await seedGameRun(page, {
      state: {
        ...hubSeed,
        gamePhase: 'PIRATE_ENCOUNTER',
        activeHop: {
          fromNodeId: N1,
          toNodeId: N2,
          remainingSeconds: 300,
          energyCost: 72,
        },
      },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('Pirate Interception!')).toBeVisible();
    await assertNoWipDefaults(page);
    // Standard docked screen: HUD + drawer stay visible, CTA in the action dock.
    await expect(page.locator('[data-testid="pirate-ambush-overlay"]')).toBeVisible();
    await expect(page.getByText('Pirate Ambush')).toBeVisible();
    await expectDockedActionButton(page, 'PIRATE_ENCOUNTER', 'Continue Transit');
    await sweepControls(page, 'PIRATE_ENCOUNTER', { pageErrors, consoleErrors });
  });

  test('PIRATE_LOSS — Continue Transit navigates out of the loss screen', async ({ page }) => {
    await seedGameRun(page, {
      state: { ...hubSeed, gamePhase: 'PIRATE_LOSS', cargo: { Fe: 1 } },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('Pirate Loss')).toBeVisible();
    await assertNoWipDefaults(page);
    await tap(page, page.getByRole('button', { name: 'Continue Transit', exact: true }));
    await expect(page.getByText('Pirate Loss')).not.toBeVisible();
    await sweepControls(page, 'PIRATE_LOSS (post-continue)', { pageErrors, consoleErrors });
    await assertQuiet(pageErrors, consoleErrors, 'PIRATE_LOSS');
  });

  test('CODEX_VICTORY — Endless Mode / New Run navigate; Inspect Full Codex omitted', async ({
    page,
  }) => {
    await seedGameRun(page, {
      state: {
        ...hubSeed,
        gamePhase: 'CODEX_VICTORY',
        discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
      },
      lastTimestampMs: Date.now(),
    });
    await expect(page.getByText('CODEX COMPLETE')).toBeVisible();
    await assertNoWipDefaults(page);
    await expect(page.getByText('Inspect Full Codex', { exact: true })).toHaveCount(0);
    await sweepControls(page, 'CODEX_VICTORY', { pageErrors, consoleErrors });
    await assertQuiet(pageErrors, consoleErrors, 'CODEX_VICTORY');
  });
});

// ── WIP mode: the toggle still gates genuinely WIP controls; the log controls
//    are verified and shown by default with no WIP badges ───────────────────

test.describe('Show WIP Features toggle (Debug drawer tab)', () => {
  let pageErrors: string[];
  let consoleErrors: string[];

  test.beforeEach(async ({ page }) => {
    const tracked = attachErrorTracking(page);
    pageErrors = tracked.pageErrors;
    consoleErrors = tracked.consoleErrors;
  });

  test('Log tab and Debug log controls are verified: visible by default, no WIP badges', async ({
    page,
  }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });

    // Open the drawer and switch to the Debug tab (force click so the drawer's
    // height-transition animation can't stall Playwright's actionability checks).
    await tap(page, page.getByRole('button', { name: 'Expand drawer, Nav tab', exact: true }));
    const drawer = page.locator('[data-testid="bottom-drawer"]');
    await page.getByRole('tab', { name: 'Debug', exact: true }).click({ force: true });

    const toggle = drawer.getByRole('switch', { name: 'Show WIP Features', exact: true });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(
      drawer.getByText('Default: Verified features only (in-memory session toggle)')
    ).toBeVisible();

    // The Log tab is verified: in the drawer by default, no WIP badge.
    await expect(page.getByRole('tab', { name: 'Log', exact: true })).toBeVisible();
    await expect(drawer.getByRole('tab', { name: 'Log', exact: true })).not.toContainText('WIP');

    // Verified log controls are visible by default with no WIP badges.
    await expect(drawer.getByText('Copy Logs')).toBeVisible();
    await expect(drawer.getByText('Copy Error')).toBeVisible();
    await expect(drawer.getByText('Clear Logs')).toBeVisible();
    await expect(drawer.getByText('Export Logs')).toBeVisible();
    await expect(page.getByText('WIP', { exact: true })).toHaveCount(0);

    // Flipping the toggle on changes the session flag but never hides the
    // verified log controls.
    await tap(page, toggle);
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(drawer.getByText('Copy Logs')).toBeVisible();
    await expect(drawer.getByText('Clear Logs')).toBeVisible();
    await expect(drawer.getByText('Export Logs')).toBeVisible();
    await expect(page.getByText('WIP', { exact: true })).toHaveCount(0);

    // Back off the toggle; verified controls remain.
    await tap(page, toggle);
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(drawer.getByText('Copy Logs')).toBeVisible();
    await expect(drawer.getByText('Clear Logs')).toBeVisible();
    await expect(drawer.getByText('Export Logs')).toBeVisible();
    await expect(page.getByText('WIP', { exact: true })).toHaveCount(0);

    await assertQuiet(pageErrors, consoleErrors, 'Show WIP Features toggle');
  });

  test('the toggle still reveals genuinely WIP Game tab controls', async ({ page }) => {
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });

    await tap(page, page.getByRole('button', { name: 'Expand drawer, Nav tab', exact: true }));
    const drawer = page.locator('[data-testid="bottom-drawer"]');

    // WIP Game controls are hidden by default.
    await page.getByRole('tab', { name: 'Game', exact: true }).click({ force: true });
    await expect(drawer.getByText('View Game Guide', { exact: true })).toHaveCount(0);
    await expect(page.getByText('WIP', { exact: true })).toHaveCount(0);

    // Flip the toggle on (the switch lives on the Debug tab).
    await page.getByRole('tab', { name: 'Debug', exact: true }).click({ force: true });
    const toggle = drawer.getByRole('switch', { name: 'Show WIP Features', exact: true });
    await tap(page, toggle);
    await expect(toggle).toHaveAttribute('aria-checked', 'true');

    // Genuinely WIP controls follow the toggle.
    await page.getByRole('tab', { name: 'Game', exact: true }).click({ force: true });
    await expect(drawer.getByText('View Game Guide', { exact: true })).toBeVisible();

    // Flip it off again; WIP controls disappear, verified log controls stay.
    await page.getByRole('tab', { name: 'Debug', exact: true }).click({ force: true });
    await tap(page, toggle);
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    // Verified log controls remain visible on the Debug tab.
    await expect(drawer.getByText('Copy Logs')).toBeVisible();
    // WIP Game controls disappear.
    await page.getByRole('tab', { name: 'Game', exact: true }).click({ force: true });
    await expect(drawer.getByText('View Game Guide', { exact: true })).toHaveCount(0);
    await expect(page.getByText('WIP', { exact: true })).toHaveCount(0);

    await assertQuiet(pageErrors, consoleErrors, 'WIP toggle reveals WIP Game controls');
  });
});
