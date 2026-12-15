import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Opens the Game tab (and its Developer channel when asked); returns the drawer. */
export async function openGameTabPanel(panel: 'Game' | 'Developer'): Promise<HTMLElement> {
  const drawer = screen.getByTestId('bottom-drawer');
  await userEvent.click(within(drawer).getByRole('tab', { name: 'Game' }));
  if (panel === 'Developer') {
    await userEvent.click(within(drawer).getByRole('radio', { name: 'Developer' }));
  }
  return drawer;
}

/** Inside the open Game tab, switches between the Game and Developer channels. */
export async function switchGameTabPanel(panel: 'Game' | 'Developer'): Promise<HTMLElement> {
  const drawer = screen.getByTestId('bottom-drawer');
  await userEvent.click(within(drawer).getByRole('radio', { name: panel }));
  return drawer;
}
