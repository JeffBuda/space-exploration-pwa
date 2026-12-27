import { fireEvent, screen } from '@testing-library/react';
import type { MapZoomTier } from '@/lib/mapZoomTier';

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

const ZOOM_STEP_LIMIT = 60;

/** Zoom the Star Map out, one step at a time, until it shows `tier` (the hub frames its system at deep). */
export function zoomMapOutTo(tier: MapZoomTier): void {
  const canvas = screen.getByTestId('star-map-canvas');
  for (let step = 0; step < ZOOM_STEP_LIMIT && canvas.dataset.zoomTier !== tier; step += 1) {
    zoomMap('out');
  }
}
