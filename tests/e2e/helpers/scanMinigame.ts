import type { Page } from '@playwright/test';

/**
 * Play the Orbital Planet Scanr until the body is scanned ("Minable Elements" shows).
 *
 * Accepts the offer when the orbit screen is showing one, then taps Scan spaced just
 * past the sim's scan gap (at most 5 steps at 60 Hz ≈ 83 ms) so every tap counts.
 * The run resolves (win or a timeout loss under load) by leaving the minigame, so the
 * tap loop re-checks both locators each iteration instead of dispatching blindly, and
 * a lost run is simply accepted again — a loss costs nothing but the attempt.
 */
export async function playScanToWin(page: Page, bodyName: string): Promise<void> {
  // Exact: the offer paragraph ("…reveal its minable elements") also substring-matches.
  const scanComplete = page.getByText('Minable Elements', { exact: true });
  const scanButton = page.getByRole('button', { name: 'Scan', exact: true });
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
      await scanButton.waitFor({ state: 'visible', timeout: 10000 });
    }
    for (let i = 0; i < 40; i++) {
      if (await visible(scanComplete)) return;
      if (!(await visible(scanButton))) break;
      // Intentional synthetic dispatch (BT-5 exception): timed sim-driving taps, not
      // a placement claim (the minigame layout audits cover reachability); the loop
      // asserts the resulting scanned state each iteration.
      await scanButton.dispatchEvent('click', undefined, { timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(100);
    }
  }
}
