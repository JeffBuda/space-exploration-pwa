import type { Page } from '@playwright/test';

export interface SeedGameRunOptions {
  state: unknown;
  lastTimestampMs: number;
}

/**
 * Writes `{ state, lastTimestampMs }` into `space_idle_db` / `gameState` /
 * `current_run` (matching src/lib/persistence.ts) in the page's main world,
 * then reloads so the app re-hydrates from the seeded run on mount.
 *
 * Reloading is required because the app reads IndexedDB once during mount;
 * writing after mount would race that read and be overwritten.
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
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Seed `space_idle_db` deterministically so tests can load mid-run states and
 * offline wake deltas without waiting in real time.
 *
 * 1. Navigate to `/` to establish the origin and mount the app once.
 * 2. Write the run into IndexedDB in the page's main world.
 * 3. Reload so the app re-hydrates from the seeded `current_run` on mount.
 */
export async function seedGameRun(page: Page, options: SeedGameRunOptions): Promise<void> {
  await page.goto('/');
  await page.evaluate(seedIndexedDbInPage, options);
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
}
