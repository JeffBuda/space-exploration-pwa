import type { Page } from '@playwright/test';

/** Phone tab-bar labels as exposed by the aria-label on the tab triggers. */
export type DrawerTabName = 'Game' | 'Missions' | 'Hold' | 'Comms';

export const DRAWER_TABS: readonly DrawerTabName[] = ['Game', 'Missions', 'Hold', 'Comms'];

/**
 * Wait for the drawer's open/close height animation to finish: the sheet's box must be
 * identical across several consecutive frames. Geometry checks taken mid-slide would
 * otherwise report transient clipping.
 */
export async function waitForDrawerSettled(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const el = document.querySelector('[data-testid="bottom-drawer"]');
        if (!el) return resolve(false);
        const read = () => JSON.stringify(el.getBoundingClientRect());
        let last = read();
        let stable = 0;
        const step = () => {
          const now = read();
          stable = now === last ? stable + 1 : 0;
          last = now;
          if (stable >= 5) resolve(true);
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      })
  );
}

/** Press a drawer tab exactly like a player does (opens the drawer when it is collapsed). */
export async function pressDrawerTab(page: Page, tab: DrawerTabName): Promise<void> {
  await page.getByRole('tab', { name: tab, exact: true }).click();
  await waitForDrawerSettled(page);
}

/** Switch a phone tab's sub-tab (Milestones | Next | Elements, StarBot | Log | Financials | Loans, …) by its pill. */
export async function pressSubTab(page: Page, name: string): Promise<void> {
  await page.getByRole('radio', { name, exact: true }).click();
}

/** Collapse the drawer with its close button. */
export async function collapseDrawer(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Collapse drawer', exact: true }).click();
  await waitForDrawerSettled(page);
}

/** Open the Game tab, switching to its Developer channel when asked. */
export async function openGameTabPanel(page: Page, panel: 'Game' | 'Developer'): Promise<void> {
  await pressDrawerTab(page, 'Game');
  if (panel === 'Developer') {
    await page.getByRole('radio', { name: 'Developer', exact: true }).click();
  }
}

/** Confirm the pre-departure transit modal (shown after Begin Transit / Continue Route). */
export async function confirmTransit(page: Page): Promise<void> {
  await page
    .getByRole('dialog', { name: /^Transit to / })
    .getByRole('button', { name: 'Begin Transit', exact: true })
    .click();
}

/** The Star Map is the main screen, so there is no tab to press: wait for the live canvas. */
export async function showStarMap(page: Page): Promise<void> {
  await page.getByTestId('star-map-canvas').waitFor({ state: 'visible' });
}

/** Minimise the open phase sheet (Spaceport, orbit, …) to its peek bar so the whole map is reachable. */
export async function minimizePhaseSheet(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Minimize / }).click();
  await page.getByTestId('phase-sheet-peek').waitFor({ state: 'visible' });
}

/** Open the Comms tab on its StarBot or Log channel. */
export async function openComms(page: Page, channel: 'StarBot' | 'Log'): Promise<void> {
  await pressDrawerTab(page, 'Comms');
  await page.getByRole('radio', { name: channel, exact: true }).click();
}
