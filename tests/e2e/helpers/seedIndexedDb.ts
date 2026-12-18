import type { Page } from '@playwright/test';

export interface SeedGameRunOptions {
  state: unknown;
  lastTimestampMs: number;
  /** Off by default, so a seeded journey's controls never sit under a first-visit help dialog. */
  tutorialEnabled?: boolean;
}

function withTutorial(state: unknown, enabled: boolean): unknown {
  if (typeof state !== 'object' || state === null) return state;
  return { ...state, tutorial: { enabled, dismissedScreenIds: [] } };
}

/**
 * Writes `{ state, lastTimestampMs }` into `space_idle_db` / `gameState` /
 * `current_run` (matching src/lib/persistence.ts) in the page's main world.
 */
async function seedIndexedDbInPage(payload: {
  state: unknown;
  lastTimestampMs: number;
}): Promise<boolean> {
  // Inlined constants: page.evaluate serializes function source, not closure scope.
  const DB_NAME = 'space_idle_db';
  const STORE_NAME = 'gameState';
  const KEY = 'current_run';
  const VERSION = 1;

  const request = indexedDB.open(DB_NAME, VERSION);
  return new Promise((resolve, reject) => {
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ state: payload.state, lastTimestampMs: payload.lastTimestampMs }, KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => reject(tx.error ?? new Error('transaction failed'));
    };
    request.onerror = () => reject(request.error ?? new Error('request failed'));
  });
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
