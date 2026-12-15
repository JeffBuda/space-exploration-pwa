import type { Page } from '@playwright/test';
import { acknowledgeHeldResult, pendingResultHeld, resultsShowing } from './acknowledgeResult';

/**
 * Play the Orbital Planet Scanr until the body is scanned ("Minable Elements" shows).
 *
 * Entry can be any of: the orbit screen showing the Scan offer, the run's Instructions
 * stage (Play + Flip a Quark), or chromeless play already under way. Play starts the
 * clock; then taps Scan spaced just past the sim's scan gap (at most 5 steps at
 * 60 Hz ≈ 83 ms) so every tap counts. The engine holds the judged run for
 * acknowledgement, so when a result is parked the tap loop stops, acknowledges it
 * (a win lands back in orbit scanned; a timeout loss lands back unscanned and the
 * offer is accepted again), and only then re-checks for the scanned state.
 */
export async function playScanToWin(page: Page, bodyName: string): Promise<void> {
  // Exact: the offer paragraph ("…reveal its minable elements") also substring-matches.
  const scanComplete = page.getByText('Minable Elements', { exact: true });
  const scanButton = page.getByRole('button', { name: 'Scan', exact: true });
  const playButton = page.getByRole('button', { name: 'Scan', exact: true });
  const offerButton = page.getByRole('button', { name: `Scan ${bodyName}`, exact: true });
  const visible = async (locator: typeof scanButton): Promise<boolean> =>
    locator.isVisible().catch(() => false);
  const anyEntryVisible = async (): Promise<boolean> =>
    (await visible(scanComplete)) ||
    (await visible(scanButton)) ||
    (await visible(playButton)) ||
    (await visible(offerButton));

  for (let attempt = 0; attempt < 4; attempt++) {
    if (await visible(scanComplete)) return;
    // A game's chunk loads lazily on first open; give the entry a moment to appear
    // instead of treating a still-loading screen as "nothing to do".
    for (let settle = 0; settle < 20 && !(await anyEntryVisible()); settle++) {
      await page.waitForTimeout(250);
    }
    if (await visible(playButton)) {
      // Instructions stage: Scan starts the clock (chromeless play follows).
      await playButton.click();
    } else if (!(await visible(scanButton))) {
      if (!(await visible(offerButton))) break;
      await offerButton.click();
      continue;
    }
    await scanButton.waitFor({ state: 'visible', timeout: 10000 });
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
