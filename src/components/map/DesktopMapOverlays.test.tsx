import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { SelectionSheetView } from '@/lib/selectionSheetView';
import { DesktopMapOverlays, type DesktopMapOverlaysProps } from './DesktopMapOverlays';

const view = (id: string, over: Partial<SelectionSheetView> = {}): SelectionSheetView => ({
  id: `system:${id}`,
  title: id.toUpperCase(),
  subtitle: 'Star system · Discovered',
  badges: [],
  details: { kind: 'system', facts: [{ label: 'Bodies', value: '1' }], badges: [] },
  ...over,
});

function renderOverlays(over: Partial<DesktopMapOverlaysProps> = {}) {
  const onClose = vi.fn();
  render(<DesktopMapOverlays preview={null} pinned={null} onClose={onClose} {...over} />);
  return { onClose };
}

describe('DesktopMapOverlays', () => {
  it('shows no inspector until a star is picked or hovered', () => {
    renderOverlays();
    expect(screen.queryByTestId('map-inspector')).not.toBeInTheDocument();
  });

  it('lists what the picked star carries', () => {
    renderOverlays({
      pinned: view('aaa', {
        details: {
          kind: 'system',
          facts: [],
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
    expect(screen.getByTestId('map-badge-lines')).toHaveTextContent('Deliver Ada Okafor · 5m left');
  });

  it('reads the picked star as an open card, closable', () => {
    const { onClose } = renderOverlays({ pinned: view('aaa') });
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('AAA');
    expect(inspector).not.toHaveAttribute('data-preview');
    screen.getByRole('button', { name: /close aaa/i }).click();
    expect(onClose).toHaveBeenCalled();
  });

  it('previews a hovered star over the picked one, without taking clicks', () => {
    const { onClose } = renderOverlays({ pinned: view('aaa'), preview: view('bbb') });
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('BBB');
    expect(inspector).toHaveAttribute('data-preview', 'true');
    expect(inspector.className).toContain('pointer-events-none');
    screen.getByRole('button', { name: /close bbb/i }).click();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps the picked card when the pointer rests on the same star', () => {
    renderOverlays({ pinned: view('aaa'), preview: view('aaa') });
    expect(screen.getByTestId('map-inspector')).not.toHaveAttribute('data-preview');
  });

  it('commits the picked action and then closes the card', () => {
    const onPress = vi.fn();
    const { onClose } = renderOverlays({
      pinned: view('sol', { action: { label: 'Scan System (5 EN)', icon: 'scan', onPress } }),
    });
    screen.getByRole('button', { name: 'Scan System (5 EN)' }).click();
    expect(onPress).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
