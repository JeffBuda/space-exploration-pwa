import type { Page } from '@playwright/test';

export interface SeedGameRunOptions {
  state: unknown;
  lastTimestampMs: number;
  /** Off by default, so a seeded journey's controls never sit under a first-visit help dialog. */
  tutorialEnabled?: boolean;
  /** Optional legacy/persisted auxiliary stores to seed before booting the app. */
  logs?: readonly unknown[];
  pybotLibrary?: readonly unknown[];
  pybotConsole?: readonly unknown[];
  pybotVmLog?: readonly unknown[];
  desktopPrefs?: string;
}

interface SeedStoresPayload {
  state: unknown;
  lastTimestampMs: number;
  logs?: readonly unknown[];
  pybotLibrary?: readonly unknown[];
  pybotConsole?: readonly unknown[];
  pybotVmLog?: readonly unknown[];
  desktopPrefs?: string;
}

function withTutorial(state: unknown, enabled: boolean): unknown {
  if (typeof state !== 'object' || state === null) return state;
  return { ...state, tutorial: { enabled, dismissedScreenIds: [] } };
}

/**
 * Writes `space_idle_db` (plus any optional auxiliary IndexedDB stores and `desktopPrefs`)
 * in the page's main world before the app boots.
 */
async function seedIndexedDbInPage(payload: SeedStoresPayload): Promise<boolean> {
  const putKeyValue = (
    dbName: string,
    storeName: string,
    entries: readonly [string, unknown][],
    keyPath?: string
  ): Promise<void> =>
    new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(storeName)) {
          if (keyPath) db.createObjectStore(storeName, { keyPath });
          else db.createObjectStore(storeName);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const [key, value] of entries) {
          if (keyPath) store.put(value);
          else store.put(value, key);
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error ?? new Error(`transaction failed: ${dbName}`));
      };
      request.onerror = () => reject(request.error ?? new Error(`open failed: ${dbName}`));
    });

  await putKeyValue('space_idle_db', 'gameState', [
    ['current_run', { state: payload.state, lastTimestampMs: payload.lastTimestampMs }],
  ]);

  if (payload.logs !== undefined) {
    await putKeyValue('space_idle_logs', 'space_idle_logs', [['ring_buffer', payload.logs]]);
  }
  if (payload.pybotLibrary !== undefined) {
    const validKeyed = payload.pybotLibrary.filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' && item !== null && 'id' in item
    );
    await putKeyValue(
      'pybot_library_db',
      'scripts',
      validKeyed.map((item, idx) => [String(idx), item]),
      'id'
    );
  }
  if (payload.pybotConsole !== undefined) {
    await putKeyValue('pybot_console_db', 'entries', [['ring', payload.pybotConsole]]);
  }
  if (payload.pybotVmLog !== undefined) {
    await putKeyValue('pybot_vmlog_db', 'entries', [['ring', payload.pybotVmLog]]);
  }
  if (payload.desktopPrefs !== undefined) {
    window.localStorage.setItem('space-exploration:desktop-prefs-v2', payload.desktopPrefs);
  }
  return true;
}

function isMinigameRun(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'gamePhase' in state &&
    state.gamePhase === 'MINIGAME'
  );
}

/** Same-origin stub page: gives us the app's IndexedDB origin without mounting the app. */
const SEED_STUB_PATH = '/__seed-stub__';

/**
 * Seed `space_idle_db` deterministically so tests can load mid-run states and
 * offline wake deltas without waiting in real time.
 *
 * 1. Open a same-origin stub page — NOT the app. Mounting the app first would
 *    make its `pagehide` handler persist the pristine INSTALL_GATE state over
 *    the seeded run when we navigate away, so every seeded test would silently
 *    land on a fresh run.
 * 2. Write the run into IndexedDB in the page's main world.
 * 3. Navigate to the app so it hydrates from the seeded `current_run` on mount.
 */
export async function seedGameRun(page: Page, options: SeedGameRunOptions): Promise<void> {
  await page.route(`**${SEED_STUB_PATH}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' })
  );
  await page.goto(SEED_STUB_PATH);
  await page.evaluate(seedIndexedDbInPage, {
    state: withTutorial(options.state, options.tutorialEnabled ?? false),
    lastTimestampMs: options.lastTimestampMs,
    logs: options.logs,
    pybotLibrary: options.pybotLibrary,
    pybotConsole: options.pybotConsole,
    pybotVmLog: options.pybotVmLog,
    desktopPrefs: options.desktopPrefs,
  });
  await page.unroute(`**${SEED_STUB_PATH}`);
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  if (isMinigameRun(options.state)) {
    // A game's code loads on first use; wait until the stage shell settles (no Loading game).
    await page.waitForFunction(
      () =>
        document.querySelector('[data-testid="app-shell"]') !== null &&
        !document.body.innerText.includes('Loading game')
    );
  }
}
