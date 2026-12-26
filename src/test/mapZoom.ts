import { fireEvent, screen } from '@testing-library/react';

/** The phone map's zoom slider. */
export const zoomSlider = (): HTMLElement => screen.getByRole('slider', { name: 'Map zoom' });

/** One zoom step in or out of the Star Map, from whichever control the layout has: the desktop buttons or the phone slider. */
export function zoomMap(direction: 'in' | 'out'): void {
  const button = screen.queryByRole('button', {
    name: direction === 'in' ? 'Zoom in' : 'Zoom out',
  });
  if (button) fireEvent.click(button);
  else fireEvent.keyDown(zoomSlider(), { key: direction === 'in' ? 'ArrowUp' : 'ArrowDown' });
}
