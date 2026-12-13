import { expect, type Page } from '@playwright/test';
import { collapseDrawer, openComms } from './drawer';

/**
 * Whether the persisted run holds a finished minigame result awaiting acknowledgement.
 * The engine parks the verdict in `minigames.pendingResult` instead of applying it; the
 * player acknowledges it with the result dock's Continue button, and a spec that finishes
 * a run reads the held flag from IndexedDB, then taps Continue (the StarBot words remain
 * a fallback path).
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

/**
 * Wait for the active minigame to finish (its result held), acknowledge it with the
 * result dock's Continue button — the player's own tap — and collapse the drawer
 * back over the destination screen. Falls back to the StarBot words if the dock
 * button never appears.
 */
export async function acknowledgeHeldResult(page: Page, timeoutMs = 10_000): Promise<void> {
  await expect.poll(() => pendingResultHeld(page), { timeout: timeoutMs }).toBe(true);
  const continueButton = page.getByRole('button', { name: /^Continue from / });
  try {
    await continueButton.click({ timeout: 3_000 });
    await expect.poll(() => pendingResultHeld(page), { timeout: timeoutMs }).toBe(false);
    return;
  } catch {
    // No dock button (older build): fall through to the StarBot acknowledgement.
  }
  await openComms(page, 'StarBot');
  const input = page.getByRole('textbox', { name: 'Message to StarBot' });
  await input.fill('acknowledge result');
  await input.press('Enter');
  // `.last()`: a journey may acknowledge more than once, and the feed keeps every reply.
  await expect(page.getByText(/Result acknowledged/).last()).toBeVisible();
  await collapseDrawer(page);
}
