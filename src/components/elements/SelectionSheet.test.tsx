import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { stubPointerEvents } from '@/test/mapDom';
import { DETENT_DRAG_THRESHOLD_PX } from '@/lib/sheetDetent';
import { SelectionSheet, type SelectionSheetProps } from './SelectionSheet';

beforeEach(stubPointerEvents);
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(props: Partial<SelectionSheetProps> = {}) {
  const onPress = vi.fn();
  const onClose = vi.fn();
  render(
    <SelectionSheet
      title="Vega"
      subtitle="Star system"
      action={{ label: 'Chart course', ariaLabel: 'Chart course to Vega', icon: 'route', onPress }}
      onClose={onClose}
      {...props}
    >
      <p>Bodies: 5</p>
    </SelectionSheet>
  );
  return { onPress, onClose, sheet: screen.getByRole('region', { name: 'Vega details' }) };
}

function drag(target: Element, deltaY: number) {
  fireEvent.pointerDown(target, { pointerId: 1, clientY: 200 });
  fireEvent.pointerMove(target, { pointerId: 1, clientY: 200 + deltaY });
  fireEvent.pointerUp(target, { pointerId: 1, clientY: 200 + deltaY });
}

describe('SelectionSheet', () => {
  it('opens at its peek: title, subtitle and one primary button, details hidden', () => {
    const { sheet } = setup();
    expect(sheet).toHaveAttribute('data-detent', 'peek');
    expect(screen.getByText('Vega')).toBeInTheDocument();
    expect(screen.getByText('Star system')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chart course to Vega' })).toBeInTheDocument();
    expect(screen.queryByText('Bodies: 5')).not.toBeInTheDocument();
  });

  it('commits through its one button', async () => {
    const { onPress } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Chart course to Vega' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('disables the button when the action is disabled', () => {
    setup({ action: { label: 'Scan', disabled: true, onPress: vi.fn() } });
    expect(screen.getByRole('button', { name: 'Scan' })).toBeDisabled();
  });

  it('shows a note in the button’s place', () => {
    setup({ action: undefined, note: 'Locked until you arrive.' });
    expect(screen.getByText('Locked until you arrive.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chart course/ })).not.toBeInTheDocument();
  });

  it('expands and folds its details from the handle, which reports aria-expanded', async () => {
    const { sheet } = setup();
    const handle = screen.getByRole('button', { name: 'Show details of Vega' });
    expect(handle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(handle);
    expect(sheet).toHaveAttribute('data-detent', 'expanded');
    expect(screen.getByText('Bodies: 5')).toBeInTheDocument();
    const fold = screen.getByRole('button', { name: 'Hide details of Vega' });
    expect(fold).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(fold);
    expect(sheet).toHaveAttribute('data-detent', 'peek');
  });

  it('closes from its close button', async () => {
    const { onClose } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Close Vega' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('has no handle and no details toggle without children', () => {
    render(<SelectionSheet title="Terra" onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /details of/ })).not.toBeInTheDocument();
  });

  it('badges sit beside the title', () => {
    setup({ badges: <span>Frontier</span> });
    expect(screen.getByText('Frontier')).toBeInTheDocument();
  });

  it('expands on a drag up and ignores the click that ends the drag', () => {
    const { sheet } = setup();
    const handle = screen.getByRole('button', { name: 'Show details of Vega' });
    drag(handle, -DETENT_DRAG_THRESHOLD_PX);
    fireEvent.click(handle);
    expect(sheet).toHaveAttribute('data-detent', 'expanded');
  });

  it('folds an expanded sheet on a drag down, then closes the peek on another', async () => {
    const { sheet, onClose } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Show details of Vega' }));
    const header = screen.getByText('Vega').closest('header');
    expect(header).not.toBeNull();
    drag(header as HTMLElement, DETENT_DRAG_THRESHOLD_PX);
    expect(sheet).toHaveAttribute('data-detent', 'peek');
    expect(onClose).not.toHaveBeenCalled();
    drag(header as HTMLElement, DETENT_DRAG_THRESHOLD_PX);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('treats a short movement as a tap', () => {
    const { sheet, onClose } = setup();
    drag(screen.getByText('Vega').closest('header') as HTMLElement, DETENT_DRAG_THRESHOLD_PX - 1);
    expect(sheet).toHaveAttribute('data-detent', 'peek');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('as a card it has no handle, always shows its details and cannot be dragged', () => {
    const { sheet, onClose } = setup({ placement: 'card' });
    expect(sheet).toHaveAttribute('data-placement', 'card');
    expect(screen.getByText('Bodies: 5')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /details of/ })).not.toBeInTheDocument();
    drag(screen.getByText('Vega').closest('header') as HTMLElement, DETENT_DRAG_THRESHOLD_PX * 2);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('omits the close button on a read-only preview', () => {
    setup({ onClose: undefined, placement: 'card' });
    expect(screen.queryByRole('button', { name: 'Close Vega' })).not.toBeInTheDocument();
  });
});
