import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { StarNode } from '@/engine/mapTypes';
import type { ShipStatusView } from '@/lib/shipStatus';
import { DesktopMapOverlays, type DesktopMapOverlaysProps } from './DesktopMapOverlays';

const node = (id: string): StarNode => ({
  id,
  name: id.toUpperCase(),
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});
const STATUS: ShipStatusView = {
  label: 'In star system',
  tone: 'neutral',
  place: 'Sol',
  canDo: [],
  notFromHere: [],
  chartNote: 'Chart freely.',
};

function renderOverlays(over: Partial<DesktopMapOverlaysProps> = {}) {
  const onClosePeek = vi.fn();
  render(
    <DesktopMapOverlays
      status={STATUS}
      currentLocationId="sol"
      hoveredNode={null}
      pinnedNode={null}
      onClosePeek={onClosePeek}
      {...over}
    />
  );
  return { onClosePeek };
}

describe('DesktopMapOverlays', () => {
  it('shows the ship status and no inspector until a star is pinned or hovered', () => {
    renderOverlays();
    expect(screen.getByTestId('ship-status')).toBeInTheDocument();
    expect(screen.queryByTestId('map-inspector')).not.toBeInTheDocument();
  });

  it('omits the status card when there is no status', () => {
    renderOverlays({ status: null });
    expect(screen.queryByTestId('ship-status')).not.toBeInTheDocument();
  });

  it('reads the pinned star, closable', () => {
    const { onClosePeek } = renderOverlays({ pinnedNode: node('aaa') });
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('AAA');
    expect(inspector).not.toHaveAttribute('data-preview');
    screen.getByRole('button', { name: /close/i }).click();
    expect(onClosePeek).toHaveBeenCalled();
  });

  it('previews a hovered star over the pinned one, without taking clicks', () => {
    renderOverlays({ pinnedNode: node('aaa'), hoveredNode: node('bbb') });
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('BBB');
    expect(inspector).toHaveAttribute('data-preview', 'true');
    expect(inspector.className).toContain('pointer-events-none');
  });

  it('keeps the pinned star when the pointer rests on it', () => {
    renderOverlays({ pinnedNode: node('aaa'), hoveredNode: node('aaa') });
    expect(screen.getByTestId('map-inspector')).not.toHaveAttribute('data-preview');
  });
});
