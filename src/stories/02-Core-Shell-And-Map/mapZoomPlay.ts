import { userEvent, within } from 'storybook/test';

/**
 * One zoom step in or out of the map inside `canvasElement`, with whichever control its layout has:
 * the desktop top bar's buttons, or the phone rail's slider (one arrow press is one zoom step).
 */
export async function stepMapZoom(canvasElement: HTMLElement, direction: 'in' | 'out') {
  const canvas = within(canvasElement);
  const button = canvas.queryByRole('button', {
    name: direction === 'in' ? 'Zoom in' : 'Zoom out',
  });
  if (button) {
    await userEvent.click(button);
    return;
  }
  canvas.getByRole('slider', { name: 'Map zoom' }).focus();
  await userEvent.keyboard(direction === 'in' ? '{ArrowUp}' : '{ArrowDown}');
}
