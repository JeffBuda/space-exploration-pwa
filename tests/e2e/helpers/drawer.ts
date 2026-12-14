import type { Page } from '@playwright/test';

/** Phone tab-bar labels as exposed by the aria-label on the tab triggers. */
export type DrawerTabName = 'Here' | 'Map' | 'Hold' | 'Missions' | 'Comms';

export const DRAWER_TABS: readonly DrawerTabName[] = ['Here', 'Map', 'Hold', 'Missions', 'Comms'];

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

/** Collapse the drawer with its close button. */
export async function collapseDrawer(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Collapse drawer', exact: true }).click();
  await waitForDrawerSettled(page);
}

/** Open the HUD `⋯` menu and pick Game or Developer; the panel shows in a sheet.
 *  Rows are named "Title. Subtitle", so match the title prefix. */
export async function openHudMenuPanel(page: Page, panel: 'Game' | 'Developer'): Promise<void> {
  await page.getByRole('button', { name: 'More options', exact: true }).click();
  const rowName = panel === 'Game' ? /^Game\./ : /^Developer\./;
  await page.getByRole('dialog').getByRole('button', { name: rowName }).click();
}

/** Confirm the pre-departure transit modal (shown after Begin Transit / Continue Route). */
export async function confirmTransit(page: Page): Promise<void> {
  await page
    .getByRole('dialog', { name: /^Transit to / })
    .getByRole('button', { name: 'Begin Transit', exact: true })
    .click();
}

/** Open the Comms tab on its StarBot or Log channel. */
export async function openComms(page: Page, channel: 'StarBot' | 'Log'): Promise<void> {
  await pressDrawerTab(page, 'Comms');
  await page.getByRole('radio', { name: channel, exact: true }).click();
}
