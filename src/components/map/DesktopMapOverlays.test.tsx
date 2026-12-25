import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { StarNode } from '@/engine/mapTypes';
import type { MapBadges } from '@/lib/mapBadges';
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
const BADGES: MapBadges = {
  aaa: [
    {
      kind: 'delivery',
      tone: 'warning',
      count: 1,
      summary: '1 delivery due',
      lines: ['Deliver Ada Okafor · 5m left'],
    },
  ],
};

function renderOverlays(over: Partial<DesktopMapOverlaysProps> = {}) {
  const onClosePeek = vi.fn();
  render(
    <DesktopMapOverlays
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
  it('shows no inspector until a star is pinned or hovered', () => {
    renderOverlays();
    expect(screen.queryByTestId('map-inspector')).not.toBeInTheDocument();
  });

  it('lists what the pinned or hovered star carries', () => {
    renderOverlays({ pinnedNode: node('aaa'), nodeBadges: BADGES });
    expect(screen.getByTestId('map-badge-lines')).toHaveTextContent('Deliver Ada Okafor · 5m left');
  });

  it('lists nothing for a star that carries nothing', () => {
    renderOverlays({ pinnedNode: node('bbb'), nodeBadges: BADGES });
    expect(screen.getByTestId('map-inspector')).toBeInTheDocument();
    expect(screen.queryByTestId('map-badge-lines')).not.toBeInTheDocument();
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
