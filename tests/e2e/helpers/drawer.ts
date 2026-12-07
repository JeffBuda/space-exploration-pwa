import type { Page } from '@playwright/test';

/** Drawer tab labels as exposed via aria-label on the tab triggers. */
export type DrawerTabName = 'Nav' | 'Cargo' | 'Co-Pilot' | 'Debug Log' | 'Game' | 'Goals' | 'Debug';

export const DRAWER_TABS: readonly DrawerTabName[] = [
  'Nav',
  'Cargo',
  'Co-Pilot',
  'Debug Log',
  'Game',
  'Goals',
  'Debug',
];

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
