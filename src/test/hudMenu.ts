import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Menu rows are named "Title. Subtitle", so match the title prefix. */
function menuRow(panel: 'Game' | 'Developer'): RegExp {
  return new RegExp(`^${panel}\\.`);
}

/** Opens the phone HUD's `⋯` menu and picks Game or Developer; returns the sheet. */
export async function openHudMenuPanel(panel: 'Game' | 'Developer'): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole('button', { name: 'More options' }));
  await userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: menuRow(panel) })
  );
  return screen.getByRole('dialog');
}

/** From a panel inside the `⋯` sheet, goes back and picks the other one. */
export async function switchHudMenuPanel(panel: 'Game' | 'Developer'): Promise<HTMLElement> {
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back' }));
  await userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: menuRow(panel) })
  );
  return screen.getByRole('dialog');
}
