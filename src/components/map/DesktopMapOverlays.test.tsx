import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { systemSheetFixture } from '@/test/selectionSheetFixture';
import { DesktopMapOverlays, type DesktopMapOverlaysProps } from './DesktopMapOverlays';

const AAA = systemSheetFixture();
const BBB = systemSheetFixture({ key: 'system:bbb', title: 'BBB' });

function renderOverlays(over: Partial<DesktopMapOverlaysProps> = {}) {
  const onClose = vi.fn();
  render(<DesktopMapOverlays hovered={null} pinned={null} onClose={onClose} {...over} />);
  return { onClose };
}

describe('DesktopMapOverlays', () => {
  it('shows no inspector until a star is pinned or hovered', () => {
    renderOverlays();
    expect(screen.queryByTestId('map-inspector')).not.toBeInTheDocument();
  });

  it('lists what the pinned star carries, as a card with its details showing', () => {
    renderOverlays({
      pinned: systemSheetFixture({
        details: {
          kind: 'system',
          facts: [],
          bodies: null,
          badges: [
            {
              kind: 'delivery',
              tone: 'warning',
              count: 1,
              summary: '1 delivery due',
              lines: ['Deliver Ada Okafor · 5m left'],
            },
          ],
        },
      }),
    });
    expect(screen.getByTestId('selection-sheet')).toHaveAttribute('data-placement', 'card');
    expect(screen.getByTestId('map-badge-lines')).toHaveTextContent('Deliver Ada Okafor · 5m left');
  });

  it('lists nothing for a star that carries nothing', () => {
    renderOverlays({ pinned: AAA });
    expect(screen.getByTestId('map-inspector')).toBeInTheDocument();
    expect(screen.queryByTestId('map-badge-lines')).not.toBeInTheDocument();
  });

  it('reads the pinned star, closable', () => {
    const { onClose } = renderOverlays({ pinned: AAA });
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('AAA');
    expect(inspector).not.toHaveAttribute('data-preview');
    screen.getByRole('button', { name: 'Close AAA' }).click();
    expect(onClose).toHaveBeenCalled();
  });

  it('previews a hovered star over the pinned one, without taking clicks or a close button', () => {
    renderOverlays({ pinned: AAA, hovered: BBB });
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('BBB');
    expect(inspector).toHaveAttribute('data-preview', 'true');
    expect(inspector.className).toContain('pointer-events-none');
    expect(screen.queryByRole('button', { name: /^Close/ })).not.toBeInTheDocument();
  });

  it('commits through the card’s button', () => {
    const onPress = vi.fn();
    const { onClose } = renderOverlays({
      pinned: systemSheetFixture({ action: { label: 'Scan Terra', onPress } }),
    });
    screen.getByRole('button', { name: 'Scan Terra' }).click();
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
