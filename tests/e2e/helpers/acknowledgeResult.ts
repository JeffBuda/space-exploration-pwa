import { expect, type Page } from '@playwright/test';

/**
 * Whether the persisted run holds a finished minigame result awaiting acknowledgement.
 * The engine parks the verdict in `minigames.pendingResult` instead of applying it; the
 * Results screen's claim/continue button acknowledges it. A spec that finishes a run reads
 * the held flag from IndexedDB, then presses that button.
 */
export async function pendingResultHeld(page: Page): Promise<boolean> {
  return page
    .evaluate(async () => {
      const DB_NAME = 'space_idle_db';
      const STORE_NAME = 'gameState';
      const KEY = 'current_run';
      const db: IDBDatabase = await new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('request failed'));
      });
      try {
        const record: unknown = await new Promise((resolve, reject) => {
          const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(KEY);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error ?? new Error('request failed'));
        });
        if (typeof record !== 'object' || record === null || !('state' in record)) return false;
        const { state } = record as { state: { minigames?: { pendingResult?: unknown } } };
        return state.minigames?.pendingResult != null;
      } finally {
        db.close();
      }
    })
    .catch(() => false);
}

/** Whether the Results screen is showing (the in-memory held result, ahead of the persisted one). */
export async function resultsShowing(page: Page): Promise<boolean> {
  return page
    .getByTestId('minigame-results')
    .isVisible()
    .catch(() => false);
}

/**
 * Wait for the active minigame to finish (its result held on the Results screen), then press
 * its claim/continue button — the player's own acknowledgement — and confirm the screen cleared.
 */
export async function acknowledgeHeldResult(page: Page, timeoutMs = 10_000): Promise<void> {
  await expect.poll(() => resultsShowing(page), { timeout: timeoutMs }).toBe(true);
  await page.getByRole('button', { name: /^(Claim and continue|Continue)$/ }).click();
  await expect(page.getByTestId('minigame-results')).toHaveCount(0);
}
