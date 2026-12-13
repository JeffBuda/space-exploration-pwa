import type { Page } from '@playwright/test';
import { acknowledgeHeldResult, pendingResultHeld, resultsShowing } from './acknowledgeResult';

/**
 * Play the Orbital Planet Scanr until the body is scanned ("Minable Elements" shows).
 *
 * Accepts the offer when the orbit screen is showing one, then taps Scan spaced just
 * past the sim's scan gap (at most 5 steps at 60 Hz ≈ 83 ms) so every tap counts.
 * The engine now holds the judged run for acknowledgement instead of applying it, so
 * when a result is parked the tap loop stops, acknowledges it (a win lands back in
 * orbit scanned; a timeout loss lands back unscanned and the offer is accepted again),
 * and only then re-checks for the scanned state.
 */
export async function playScanToWin(page: Page, bodyName: string): Promise<void> {
  // Exact: the offer paragraph ("…reveal its minable elements") also substring-matches.
  const scanComplete = page.getByText('Minable Elements', { exact: true });
  const scanButton = page.getByRole('button', { name: 'Scan', exact: true });
  const playButton = page.getByRole('button', { name: 'Play', exact: true });
  const offerButton = page.getByRole('button', { name: `Scan ${bodyName}`, exact: true });
  const visible = async (locator: typeof scanButton): Promise<boolean> =>
    locator.isVisible().catch(() => false);

  for (let attempt = 0; attempt < 3; attempt++) {
    if (await visible(scanComplete)) return;
    // The minigame screen mounts lazily after the offer is accepted; wait for its
    // Scan button (or for the offer itself, on a fresh entry) before tapping.
    await scanButton.waitFor({ state: 'visible', timeout: 2000 }).catch(() => {});
    if (!(await visible(scanButton))) {
      if (!(await visible(offerButton))) break;
      await offerButton.click();
      await scanButton.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    }
    // The run opens on Instructions; Play starts the clock (chromeless play).
    if ((await visible(playButton)) && !(await visible(scanButton))) {
      await playButton.click();
      await scanButton.waitFor({ state: 'visible', timeout: 10000 });
    }
    for (let i = 0; i < 60; i++) {
      if (await visible(scanComplete)) return;
      if ((await pendingResultHeld(page)) || (await resultsShowing(page))) {
        await acknowledgeHeldResult(page);
        break;
      }
      if (!(await visible(scanButton))) break;
      await scanButton.dispatchEvent('click', undefined, { timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(100);
    }
  }
}
