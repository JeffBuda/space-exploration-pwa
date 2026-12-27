import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GAME_CONSTANTS } from '@/engine/constants';
import { stubPointerEvents } from '@/test/mapDom';
import { MapSideRail, type MapSideRailProps } from './MapSideRail';

function renderRail(overrides: Partial<MapSideRailProps> = {}) {
  const props = {
    shipFocusStep: 'recenter' as const,
    onFocusShip: vi.fn(),
    scale: 1,
    minScale: GAME_CONSTANTS.MIN_MAP_ZOOM,
    onZoomTo: vi.fn(),
    ...overrides,
  };
  render(<MapSideRail {...props} />);
  return props;
}

beforeEach(() => stubPointerEvents());

describe('MapSideRail', () => {
  it('stacks the ship button above the zoom slider', () => {
    renderRail();
    const ship = screen.getByTestId('ship-focus-button');
    const slider = screen.getByRole('slider', { name: 'Map zoom' });
    expect(ship.compareDocumentPosition(slider)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByRole('button', { name: /^Zoom (in|out)$/ })).not.toBeInTheDocument();
  });

  it('is one touch target wide, and the slider takes the height left under the ship button', () => {
    renderRail();
    expect(screen.getByTestId('map-side-rail')).toHaveClass('w-[44px]', 'flex-col');
    expect(screen.getByRole('slider', { name: 'Map zoom' })).toHaveClass('flex-1', 'min-h-0');
  });

  it('has no Edit or View switch: a tap selects and the sheet’s button commits', () => {
    renderRail();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('presses the ship button', async () => {
    const props = renderRail();
    await userEvent.click(screen.getByTestId('ship-focus-button'));
    expect(props.onFocusShip).toHaveBeenCalledOnce();
  });

  it('names the zoom for assistive tech and steps it one zoom step per arrow press', () => {
    const props = renderRail({ scale: 2 });
    const slider = screen.getByRole('slider', { name: 'Map zoom' });
    expect(slider).toHaveAttribute('aria-valuetext', '2.0x');
    fireEvent.keyDown(slider, { key: 'ArrowUp' });
    expect(props.onZoomTo).toHaveBeenLastCalledWith(
      expect.closeTo(2 * GAME_CONSTANTS.MAP_ZOOM_STEP, 9)
    );
    fireEvent.keyDown(slider, { key: 'ArrowDown' });
    expect(props.onZoomTo).toHaveBeenLastCalledWith(
      expect.closeTo(2 / GAME_CONSTANTS.MAP_ZOOM_STEP, 9)
    );
  });

  it('puts the closest zoom at the top and the widest at the bottom', () => {
    const props = renderRail({ scale: 3 });
    const slider = screen.getByRole('slider', { name: 'Map zoom' });
    fireEvent.keyDown(slider, { key: 'End' });
    expect(props.onZoomTo).toHaveBeenLastCalledWith(expect.closeTo(GAME_CONSTANTS.MAX_MAP_ZOOM, 9));
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(props.onZoomTo).toHaveBeenLastCalledWith(expect.closeTo(GAME_CONSTANTS.MIN_MAP_ZOOM, 9));
  });

  it('stretches the slider down to a lower zoom floor on a vast chart', () => {
    const props = renderRail({ scale: 0.001, minScale: 0.0004 });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Map zoom' }), { key: 'Home' });
    expect(props.onZoomTo).toHaveBeenLastCalledWith(expect.closeTo(0.0004, 9));
  });
});
